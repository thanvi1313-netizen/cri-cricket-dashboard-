# Highlight video attribution

The sample highlight clips in this folder are real cricket footage published by
**Acabashi** on Wikimedia Commons under the
[Creative Commons Attribution-ShareAlike 4.0 International licence (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/).

They show Aythorpe Roding CC v Terling CC (Essex, England) and are used here as
stand-in demonstration footage for the CricIQ dashboard. They are not footage of
the fictional India v Australia match described by the dashboard's sample data.

| Local file | Source (Wikimedia Commons) |
| --- | --- |
| `bowled.webm`, `bowled.mov` | [Video 1 – batsman clean bowled out](https://commons.wikimedia.org/wiki/File:Aythorpe_Roding_CC_v_Terling_CC,_Essex,_England_Video_1_batsman_clean_bowled_out.webm) |
| `cover-drives.webm`, `cover-drives.mov` | [Video 2 – batsman hits cover drives](https://commons.wikimedia.org/wiki/File:Aythorpe_Roding_CC_v_Terling_CC,_Essex,_England_Video_2_batsman_hits_cover_drives.webm) |
| `six.webm`, `six.mov` | [Video 4 – bowler hit for six](https://commons.wikimedia.org/wiki/File:Aythorpe_Roding_CC_v_Terling_CC,_Essex,_England_Video_4_bowler_hit_for_six.webm) |
| `beamer.webm`, `beamer.mov` | [Video 6 – full toss beamer hit to on side for run](https://commons.wikimedia.org/wiki/File:Aythorpe_Roding_CC_v_Terling_CC,_Essex,_England_Video_6_full_toss_beamer_hit_to_on_side_for_run.webm) |

`.webm` files are the freely licensed 480p VP9 transcodes; `.mov` files are the
H.264 360p transcodes provided as a fallback for browsers without VP9 support.
Both are redistributed unmodified under the same CC BY-SA 4.0 licence, which
requires this attribution to be kept with the files. `scripts/fetch-highlights.sh`
re-downloads them from Wikimedia Commons.
