---
name: short-film
title: Short film, step by step
title_ar: فيلم قصير خطوة بخطوة
description: A 15–60 second film that keeps the same faces and places from the first shot to the last, without wasting credits.
description_ar: فيلم من 15 إلى 60 ثانية يحافظ على الوجوه والأماكن نفسها من أول لقطة إلى آخرها دون هدر الرصيد.
---

# Short film, step by step

Before you start
- Call `nooi_credits`. Making pictures, videos, voices and music costs credits; editing in nooi Studio is free. Tell the user what you will make and roughly how many jobs it needs, and wait for a yes before the first paid job.
- Call `nooi_studio_guide` once: it has the exact fields of every edit used below.
- Words the user gave stay as they gave them.

Steps
1. Story: one line — who, what they want, what stops them — then three to five turning points. Show it to the user.
2. Pictures before video. `nooi_generate_image` for each person (close-up, plain grey background), each place (three-quarter view, one visible light source, one large landmark, no people) and each object seen in more than two shots. The user approves every one; nothing is filmed from a picture they didn't approve.
3. Shot list: size, angle and lens; what happens from start to end; the line; seconds. Start wide, change the size at every cut. A shot with an empty field isn't ready.
4. First line of every video prompt is how it is filmed ("Medium shot, over the shoulder, 50mm lens"), then who is where compared with the landmark, then the action with its times. For a feeling give the situation, not the face muscles.
5. Make small takes first. Look at each from the bottom up: is everything whole, does it make sense, is it believed. Change ONE thing for the next take.
6. `nooi_studio_new`, the chosen takes in order, cut to their best seconds; sounds of the place, music, one look over all. Raise the quality of the shots that stay, only then.
