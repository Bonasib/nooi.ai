---
name: performance-ads
title: Performance ads
title_ar: إعلانات أداء
description: Several short vertical ads for one product, each with a different first three seconds, so the user can test which one works.
description_ar: عدة إعلانات قصيرة عمودية لمنتج واحد، لكل منها بداية مختلفة، لتجربة أيها أنجح.
---

# Performance ads

Before you start
- Call `nooi_credits`. Making pictures, videos, voices and music costs credits; editing in nooi Studio is free. Tell the user what you will make and roughly how many jobs it needs, and wait for a yes before the first paid job.
- Call `nooi_studio_guide` once: it has the exact fields of every edit used below.
- Words the user gave stay as they gave them. Never invent a price, a claim, a review or a result about their product: ask, or leave it out.

Ask for (only what is missing)
- the product: a photo in the library (`nooi_list_assets`), its name, one true benefit, the offer if there is one
- who it is for, the language and dialect, how many ads (default 4)

Steps
1. Write one idea per ad. Change the opening, keep the product and the offer the same. Openings that differ for real: the problem seen in one second · the product used by someone · a question · a before and after the user can prove · the object on its own, very close.
2. For each ad make one or two shots: `nooi_generate_video` with `start_image_url` = the product photo, 9:16, 5 seconds. Describe only what the camera sees.
3. One voice-over per ad: `nooi_generate_sound` kind voice, 25 to 35 words for 12 seconds, in the user's dialect.
4. `nooi_studio_new` (9:16), then `nooi_studio_edit`: the shots, the voice-over, captions of the words said, the product's name in the first 2 seconds, the offer and what to do at the end. Keep words out of the top 12% and the bottom 20% of the frame.
5. `nooi_studio_look` at the first second, the middle and the end of each ad. Fix what covers the product or runs off the frame.
6. Make the next ad as a new project, so each can be exported alone.

Finish with a table: ad, its opening, its length, its link.
