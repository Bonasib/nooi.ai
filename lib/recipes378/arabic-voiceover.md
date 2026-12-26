---
name: arabic-voiceover
title: Arabic voice-over
title_ar: تعليق صوتي عربي
description: A script rewritten the way people in that dialect speak, then read aloud.
description_ar: نص يُعاد كتابته كما يتحدث أهل اللهجة ثم يُقرأ بصوت طبيعي.
---

# Arabic voice-over

Before you start
- Call `nooi_credits`. Making pictures, videos, voices and music costs credits; editing in nooi Studio is free. Tell the user what you will make and roughly how many jobs it needs, and wait for a yes before the first paid job.
- Call `nooi_studio_guide` once: it has the exact fields of every edit used below.
- Words the user gave stay as they gave them. Never invent a price, a claim, a review or a result about their product: ask, or leave it out.

Steps
1. Ask for the dialect: Najdi, Hijazi, Gulf, Egyptian, Levantine or Standard Arabic. Don't mix them.
2. Rewrite for the ear: short sentences, everyday words of that dialect, a pause where a person breathes. Keep names, numbers and prices exactly. Write numbers as words when they are said in a special way.
3. Show the script. 130 to 150 Arabic words are about one minute.
4. `nooi_generate_sound` kind voice, with the dialect and the gender the user asked for.
5. Put it in the project and add captions of the words that are said, not of the first draft.
