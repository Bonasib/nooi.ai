---
name: ai-actor
title: AI actor
title_ar: ممثل بالذكاء الاصطناعي
description: One invented person who looks the same in every shot, speaking to the camera about a product or an idea.
description_ar: شخص مبتكر يظهر بالشكل نفسه في كل لقطة ويتحدث إلى الكاميرا.
---

# AI actor

Before you start
- Call `nooi_credits`. Making pictures, videos, voices and music costs credits; editing in nooi Studio is free. Tell the user what you will make and roughly how many jobs it needs, and wait for a yes before the first paid job.
- Call `nooi_studio_guide` once: it has the exact fields of every edit used below.
- Words the user gave stay as they gave them. Never invent a price, a claim, a review or a result about their product: ask, or leave it out.

Rules
- The person is invented. Don't copy a real person's face or name, and don't present the actor as a real customer: an actor doesn't give a testimonial of their own use.

Steps
1. Settle the actor in one line that never changes: age, build, hair, clothes, place, light. Reuse that line word for word in every prompt.
2. `nooi_generate_image`, 9:16, the actor at eye level, chest up, looking at the lens, plain light. Show it to the user and wait for a yes: every shot starts from it.
3. Write the lines for the ear: short sentences, one idea each, 2.3 words a second at most.
4. For each shot use `nooi_generate_video` with that picture as `start_image_url`. Change only the framing and the action.
5. Voice: `nooi_generate_sound` kind voice with the actor's gender and dialect, one voice for the whole video.
6. In nooi Studio, put the shots over the voice. Lips: ask the user to press Audio → "Lips that follow the voice" on the shots where the mouth is seen; it is a paid step they start themselves.
7. Check with `nooi_studio_look` that the face, hair and clothes are the same in every shot. Make a shot again rather than hide a different face.
