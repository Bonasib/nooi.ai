---
name: storyboards
title: Storyboard
title_ar: ستوري بورد
description: A script or an idea as numbered frames the user can approve before anything expensive is made.
description_ar: نص أو فكرة تتحول إلى لقطات مرقمة يوافق عليها المستخدم قبل صنع الفيديو.
---

# Storyboard

Before you start
- Call `nooi_credits`. Making pictures, videos, voices and music costs credits; editing in nooi Studio is free. Tell the user what you will make and roughly how many jobs it needs, and wait for a yes before the first paid job.
- Call `nooi_studio_guide` once: it has the exact fields of every edit used below.
- Words the user gave stay as they gave them. Never invent a price, a claim, a review or a result about their product: ask, or leave it out.

Steps
1. `nooi_storyboard` with the script and the number of frames (12 for a one-minute film is a good start). Read the result: each frame has one action the camera can see.
2. Rewrite frames that only say a feeling. "She is nervous" becomes "she turns the ring on her finger twice".
3. Vary the size: wide, medium, close. Two frames next to each other never have the same size and angle.
4. Make the pictures with `nooi_generate_image`, all in the film's own shape. Repeat the same description of each person, place and object in every prompt.
5. `nooi_studio_new`, then put the pictures in order, each as long as its shot, with the frame number and the line said as small text.
6. Give the user the link and the list of frames. Change the frames they name; only then make videos from the approved pictures (`nooi_generate_video` with each picture as `start_image_url`).
