"""Classify scoreboard changes and merge them with excitement peaks.

Classification is deliberately rule based and conservative. Only a validated
scoreboard change can produce a Wicket, Four or Six:

* Wicket — the wicket count rose by one, at most two runs were added, and the
  over counter advanced (or could not be read at all).
* Four / Six — the run count rose by exactly four or six with no wicket change
  and the over counter advanced (or could not be read).
* Unclassified — a real score change that does not fit those rules (two wickets
  between reads, five or more runs between reads, no ball progression). It is
  kept for review, never relabelled as a boundary.
* Key Moment — a strong audio/crowd/motion/scene-change peak with no scoreboard
  evidence at that moment.

Nothing here invents an event: a scoreboard change that only added singles or
twos is dropped, and a replay or an advert is rejected earlier by the OCR
tracker because its region appearance changed.
"""

from __future__ import annotations

from collections import Counter

import numpy as np

from .config import Settings
from .detection import FeatureTrack, normalised_signals
from .ocr import ScoreboardResult

CATEGORY_LABELS = {
    "wicket": "Wicket",
    "four": "Four",
    "six": "Six",
    "key_moment": "Key Moment",
    "unclassified": "Unclassified",
}

PREFERENCE_BY_CATEGORY = {
    "wicket": "wickets",
    "four": "fours",
    "six": "sixes",
    "key_moment": "keyMoments",
    "unclassified": "keyMoments",
}

CLASSIFIED = {"wicket", "four", "six"}


def _support(tracks: dict, moment: float, bin_seconds: float, window: float = 3.0) -> float:
    """How excited the recording was around a moment, on a 0-1 scale."""
    score = tracks.get("score")
    if score is None or score.size == 0 or bin_seconds <= 0:
        return 0.0
    low = max(0, int((moment - window) / bin_seconds))
    high = min(int(score.size), int((moment + window) / bin_seconds) + 1)
    if high <= low:
        return 0.0
    peak = float(np.max(score[low:high]))
    # 0.45 is a realistically strong combined peak for these normalised signals.
    return round(min(1.0, max(0.0, peak / 0.45)), 3)


def _signal_window(
    tracks: dict,
    moment: float,
    bin_seconds: float,
    *,
    ocr_stability: float,
    window: float = 3.0,
) -> dict:
    values: dict[str, float] = {}
    for key in ("audio", "crowd", "motion", "scene"):
        array = tracks.get(key)
        if array is None or array.size == 0 or bin_seconds <= 0:
            values[key] = 0.0
            continue
        low = max(0, int((moment - window) / bin_seconds))
        high = min(int(array.size), int((moment + window) / bin_seconds) + 1)
        values[key] = round(float(np.mean(array[low:max(low + 1, high)])), 3) if high > low else 0.0
    values["ocr"] = round(float(ocr_stability), 3)
    return values


def _describe_ball_progression(advanced: bool | None, evidence: list[str]) -> None:
    if advanced is True:
        evidence.append("The over counter advanced, which is consistent with a legal delivery.")
    elif advanced is False:
        evidence.append(
            "The over counter did not advance, so this score change may not belong to the "
            "current delivery."
        )
    else:
        evidence.append("The over counter could not be read, so ball progression is unconfirmed.")


def _classify_transition(transition: dict) -> dict:
    """Map one accepted score change onto a category, or explain why it is not one."""
    previous = transition["previous"]
    current = transition["current"]
    runs_delta = int(current["runs"]) - int(previous["runs"])
    wickets_delta = int(current["wickets"]) - int(previous["wickets"])
    advanced = transition.get("overs_advanced")
    balls_delta = transition.get("balls_delta")

    evidence = [
        f"Scoreboard changed from {previous['runs']}/{previous['wickets']} "
        f"to {current['runs']}/{current['wickets']}"
        + (f" at {current['overs']:.1f} overs." if current.get("overs") is not None else ".")
    ]
    _describe_ball_progression(advanced, evidence)

    verdict = {
        "category": None,
        "ignored": None,
        "runs_delta": runs_delta,
        "wickets_delta": wickets_delta,
        "evidence": evidence,
        "reason": "",
    }

    if runs_delta == 0 and wickets_delta == 0:
        verdict["ignored"] = "no_change"
        return verdict

    # Ball progression is the strongest guard against "+4 runs must be a four".
    # If the over count moved by more than two balls, the runs were accumulated
    # across several deliveries and no single shot can be claimed.
    if balls_delta is not None and balls_delta > 2:
        verdict["category"] = "unclassified"
        verdict["reason"] = (
            f"The over count moved by {balls_delta} balls between two reads, so the score "
            "change spans more than one delivery and the scoring shot cannot be identified."
        )
        evidence.append(verdict["reason"])
        return verdict

    if wickets_delta >= 1:
        if wickets_delta == 1 and 0 <= runs_delta <= 2:
            if advanced is False:
                verdict["category"] = "unclassified"
                verdict["reason"] = (
                    "The wicket count rose but the over counter did not advance, so this is "
                    "kept unclassified rather than reported as a wicket."
                )
                evidence.append(verdict["reason"])
            else:
                verdict["category"] = "wicket"
                evidence.append(
                    "One wicket was added; up to two runs can be credited on the same delivery."
                )
            return verdict

        verdict["category"] = "unclassified"
        wicket_word = "wicket" if wickets_delta == 1 else "wickets"
        verdict["reason"] = (
            f"{wickets_delta} {wicket_word} and {runs_delta} runs appeared between two "
            "scoreboard reads, so the deliveries could not be separated."
        )
        evidence.append(verdict["reason"])
        return verdict

    # No wicket change: only a clean four or six is a boundary claim.
    if runs_delta in (1, 2, 3):
        verdict["ignored"] = "run_update"
        return verdict

    if runs_delta == 4:
        if advanced is False:
            verdict["category"] = "unclassified"
            verdict["reason"] = (
                "Four runs appeared but the over counter did not advance, so a boundary "
                "cannot be confirmed."
            )
            evidence.append(verdict["reason"])
        else:
            verdict["category"] = "four"
            evidence.append("Exactly four runs were added with no wicket change.")
            if advanced is None:
                evidence.append(
                    "Classification assumes one delivery scored four; ball progression could "
                    "not be verified from the scoreboard."
                )
        return verdict

    if runs_delta == 6:
        if advanced is False:
            verdict["category"] = "unclassified"
            verdict["reason"] = (
                "Six runs appeared but the over counter did not advance, so a six cannot be "
                "confirmed."
            )
            evidence.append(verdict["reason"])
        else:
            verdict["category"] = "six"
            evidence.append("Exactly six runs were added with no wicket change.")
            if advanced is None:
                evidence.append(
                    "Classification assumes one delivery scored six; ball progression could "
                    "not be verified from the scoreboard."
                )
        return verdict

    verdict["category"] = "unclassified"
    if runs_delta == 5:
        verdict["reason"] = (
            "Five runs appeared between two reads (for example a boundary plus a single, or "
            "overthrows), so the scoring shot cannot be identified."
        )
    else:
        verdict["reason"] = (
            f"{runs_delta} runs appeared between two scoreboard reads, which spans more than "
            "one delivery, so the individual shots cannot be separated."
        )
    evidence.append(verdict["reason"])
    return verdict


def _ocr_confidence(category: str, stability: float, support: float, advanced: bool | None) -> tuple[float, dict]:
    if category in CLASSIFIED:
        raw = 0.45 + 0.25 * stability + 0.2 * support
        if advanced is None:
            # Ball progression unverified: keep the claim, lower the confidence.
            raw -= 0.05
        confidence = round(min(0.92, max(0.3, raw)), 2)
    else:
        confidence = round(min(0.55, 0.3 + 0.15 * stability), 2)

    factors = {
        "ocr_stability": round(stability, 3),
        "excitement": round(support, 3),
        "ball_progression": (
            "verified" if advanced is True else "not_advanced" if advanced is False else "unknown"
        ),
    }
    return confidence, factors


def _clip_window(moment: float, duration: float, settings: Settings) -> tuple[float, float]:
    start = max(0.0, moment - settings.score_pre_roll_seconds)
    end = min(duration, moment + settings.score_post_roll_seconds)
    if end - start < 3.0 and duration > 0:
        end = min(duration, start + min(3.0, duration))
    return round(start, 2), round(max(end, start + 0.5), 2)


def _build_from_transitions(
    scoreboard: ScoreboardResult,
    tracks: dict,
    features: FeatureTrack,
    settings: Settings,
) -> tuple[list[dict], Counter, Counter]:
    events: list[dict] = []
    ignored: Counter = Counter()
    categories: Counter = Counter()

    for transition in scoreboard.transitions:
        verdict = _classify_transition(transition)
        if verdict["category"] is None:
            ignored[verdict["ignored"] or "unknown"] += 1
            continue

        category = verdict["category"]
        stability = min(1.0, max(0.0, float(transition["confirming_reads"]) / 3.0))
        support = _support(tracks, transition["time"], features.bin_seconds)
        confidence, factors = _ocr_confidence(
            category, stability, support, transition.get("overs_advanced")
        )
        if transition.get("ambiguous"):
            # More than one score-like reading on the overlay: keep the claim but
            # make the uncertainty visible instead of raising confidence.
            confidence = max(0.3, round(confidence - 0.05, 2))
            factors["ambiguous_reading"] = True
            verdict["evidence"].append(
                "The OCR also produced a different score-like reading, so this score change is "
                "less certain; review the OCR debugging preview."
            )
        signals = _signal_window(
            tracks,
            transition["time"],
            features.bin_seconds,
            ocr_stability=stability,
        )
        start, end = _clip_window(transition["time"], features.duration, settings)

        evidence = list(verdict["evidence"])
        evidence.append(
            f'Scoreboard read as "{transition["text"]}" '
            f"({round(float(transition['text_confidence']) * 100)}% OCR confidence) and held for "
            f"{transition['confirming_reads']} consecutive reads."
        )
        excitement = max(signals.get("audio", 0.0), signals.get("crowd", 0.0))
        if excitement >= 0.35:
            evidence.append(
                f"Audio/crowd support: {round(excitement * 100)}% around this moment."
            )
        else:
            evidence.append("No strong crowd/audio spike accompanied this score change.")

        events.append(
            {
                "type": category,
                "event": CATEGORY_LABELS[category],
                "category": CATEGORY_LABELS[category],
                "timestamp": round(float(transition["time"]), 2),
                "start": start,
                "end": end,
                "duration": round(end - start, 2),
                "over": transition["current"].get("overs"),
                "confidence": confidence,
                "confidence_factors": factors,
                "signals": signals,
                "evidence": evidence,
                "score_change": {
                    "from": dict(transition["previous"]),
                    "to": dict(transition["current"]),
                },
                "source": "scoreboard OCR + audio/motion/scene support",
                "detection": "scoreboard",
            }
        )
        categories[category] += 1

    return events, ignored, categories


def _build_key_moment(event: dict, tracks: dict, features: FeatureTrack) -> dict:
    moment = float(event.get("timestamp") or 0.0)
    signals = dict(event.get("signals") or {})
    signals.setdefault("ocr", 0.0)
    support = _support(tracks, moment, features.bin_seconds)

    labels = {"audio": "Audio", "crowd": "Crowd", "motion": "Motion", "scene": "Scene"}
    strongest = max(
        ((key, float(signals.get(key, 0.0))) for key in labels),
        key=lambda item: item[1],
    )
    evidence = [
        "No scoreboard change was read at this moment, so no wicket, four or six is claimed."
    ]
    if strongest[1] > 0:
        evidence.append(
            f"Strongest signal: {labels[strongest[0]]} at {round(strongest[1] * 100)}% "
            "within the clip window."
        )
    evidence.append(f"Combined excitement support: {round(support * 100)}%.")

    return {
        "type": "key_moment",
        "event": CATEGORY_LABELS["key_moment"],
        "category": CATEGORY_LABELS["key_moment"],
        "timestamp": round(moment, 2),
        "start": float(event.get("start", 0.0)),
        "end": float(event.get("end", 0.0)),
        "duration": float(event.get("duration", 0.0)),
        "over": None,
        "confidence": float(event.get("confidence", 0.0)),
        "confidence_factors": {"excitement": support, "ocr_stability": 0.0},
        "signals": signals,
        "evidence": evidence,
        "score_change": None,
        "source": "audio + crowd + motion + scene-change heuristic",
        "detection": "heuristic",
    }


def _dedupe(events: list[dict], gap: float) -> tuple[list[dict], int]:
    """Remove duplicate detections of the same moment."""
    events = sorted(events, key=lambda item: (item["timestamp"], -item["confidence"]))
    kept: list[dict] = []
    removed = 0

    for event in events:
        duplicate = None
        for existing in kept:
            if abs(event["timestamp"] - existing["timestamp"]) > gap:
                continue
            if event["type"] == existing["type"]:
                duplicate = existing
                break
            if event["type"] in CLASSIFIED and existing["type"] in CLASSIFIED:
                duplicate = existing
                break

        if duplicate is None:
            kept.append(event)
            continue

        removed += 1
        if event["confidence"] > duplicate["confidence"]:
            duplicate.update(event)
        duplicate["evidence"] = list(
            dict.fromkeys(
                list(duplicate.get("evidence") or []) + ["A second reading of the same moment was merged."]
            )
        )

    return kept, removed


def build_events(
    features: FeatureTrack,
    heuristic: list[dict],
    heuristic_notes: list[str],
    scoreboard: ScoreboardResult,
    settings: Settings,
    preferences: dict,
) -> tuple[list[dict], list[str], dict]:
    tracks = normalised_signals(features)
    notes: list[str] = list(scoreboard.notes) + list(heuristic_notes)

    ocr_events, ignored, detected = _build_from_transitions(
        scoreboard, tracks, features, settings
    )

    merge_window = settings.ocr_merge_window_seconds
    absorbed = 0
    key_events: list[dict] = []

    for event in heuristic:
        moment = float(event.get("timestamp") or 0.0)
        nearby = next(
            (
                candidate
                for candidate in ocr_events
                if abs(candidate["timestamp"] - moment) <= merge_window
            ),
            None,
        )
        if nearby is not None:
            absorbed += 1
            nearby["evidence"].append(
                "An audio/motion/scene-change spike also occurred within "
                f"{merge_window:.0f}s, which supports the scoreboard reading."
            )
            continue
        key_events.append(_build_key_moment(event, tracks, features))

    # A key-moment clip that overlaps a classified clip would show the same action twice.
    overlapping = [
        event
        for event in key_events
        if any(
            event["start"] < other["end"] and event["end"] > other["start"]
            for other in ocr_events
        )
    ]
    if overlapping:
        key_events = [event for event in key_events if event not in overlapping]
        absorbed += len(overlapping)

    events, duplicates = _dedupe(ocr_events + key_events, settings.merge_gap_seconds)

    requested = preferences.get("events") if isinstance(preferences, dict) else None
    requested_set = {str(item) for item in requested} if isinstance(requested, list) else set()

    if requested_set:
        allowed = {
            category
            for category, preference in PREFERENCE_BY_CATEGORY.items()
            if preference in requested_set
        }
        excluded = [event for event in events if event["type"] not in allowed]
        events = [event for event in events if event["type"] in allowed]
    else:
        excluded = []

    dropped_for_limit = 0
    if len(events) > settings.max_clips:
        ranked = sorted(events, key=lambda item: item["confidence"], reverse=True)
        events = ranked[: settings.max_clips]
        dropped_for_limit = len(ranked) - settings.max_clips

    events.sort(key=lambda item: item["timestamp"])
    for index, event in enumerate(events, start=1):
        event["id"] = f"event-{index:02d}"

    final_counts = Counter(event["type"] for event in events)
    excluded_counts = Counter(event["type"] for event in excluded)

    # -- notes -----------------------------------------------------------
    order = {category: index for index, category in enumerate(CATEGORY_LABELS)}
    if detected:
        summary = ", ".join(
            f"{count} {CATEGORY_LABELS[category]}"
            for category, count in sorted(detected.items(), key=lambda item: order.get(item[0], 99))
        )
        notes.append(f"Scoreboard classification produced {summary}.")
    elif scoreboard.detected:
        notes.append(
            "The scoreboard was located but no accepted score change reached a wicket, four, six "
            "or unclassified moment."
        )

    if ignored["run_update"]:
        notes.append(
            f"{ignored['run_update']} run-only scoreboard update(s) (singles, twos or threes) "
            "were not highlighted."
        )
    if ignored["no_change"]:
        notes.append(
            f"{ignored['no_change']} scoreboard change(s) did not move the score and were ignored."
        )

    if scoreboard.replay_rejections:
        notes.append(
            f"{scoreboard.replay_rejections} read(s) were rejected as a replay, a repeated score "
            "change or a backwards score, so the same action was not clipped twice."
        )
    if scoreboard.duplicate_transitions:
        notes.append(
            f"{scoreboard.duplicate_transitions} duplicate score transition(s) were dropped."
        )

    if absorbed:
        notes.append(
            f"{absorbed} separate excitement peak(s) were merged into the scoreboard moment they "
            "belonged to, so the same action is not clipped twice."
        )
    if duplicates:
        notes.append(f"{duplicates} duplicate detection(s) of the same moment were merged.")

    if requested_set:
        if excluded:
            excluded_summary = ", ".join(
                f"{count} {CATEGORY_LABELS[category]}"
                for category, count in sorted(excluded_counts.items())
            )
            notes.append(
                "Your highlight preferences excluded "
                f"{excluded_summary}. Clear or widen the preferences to include them."
            )
        else:
            notes.append("Every detected moment matched the selected highlight preferences.")

    if dropped_for_limit:
        notes.append(
            f"{dropped_for_limit} lower-confidence moment(s) were skipped to stay within the "
            f"{settings.max_clips}-clip limit."
        )

    if scoreboard.detected:
        if not scoreboard.score_reads:
            notes.append(
                "The scoreboard region was located but no stable runs/wickets reading could be "
                "confirmed, so score information is shown as N/A and no wicket, four or six was "
                "claimed."
            )
        notes.append(
            "Scoreboard analysis cannot identify the type of dismissal, and a replay that shows "
            "the same score change is rejected only when it repeats the exact runs/wickets pair. "
            "Treat classified moments as scoreboard-backed candidates for review."
        )

    summary = {
        **scoreboard.summary(),
        "categories": dict(final_counts),
        "detected_categories": {key: int(value) for key, value in detected.items()},
        "excluded_categories": dict(excluded_counts),
        "heuristic_candidates": len(heuristic),
        "merged_heuristic": absorbed,
        "duplicates_removed": duplicates,
        "ignored_run_updates": ignored["run_update"],
        "preferences": sorted(requested_set),
    }

    return events, notes, summary
