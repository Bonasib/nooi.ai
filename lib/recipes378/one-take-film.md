---
name: one-take-film
title: A film from one take
title_ar: فيلم من لقطة واحدة
description: One plain recording of a person talking becomes many scenes - other places, clothes, light and cameras - with the same performance and voice.
description_ar: تسجيل عادي لشخص يتكلم يتحول إلى مشاهد كثيرة، بأماكن وملابس وإضاءة وكاميرات مختلفة، بالأداء والصوت نفسيهما.
---

# A film from one take

Before you start
- Call `nooi_credits`. Every scene costs credits. Tell the user how many scenes you plan and wait for a yes before the first one.
- Only use a recording of the user, or of someone who agreed to it.

Steps
1. Cut the recording where the speaker pauses, 4 to 8 seconds a scene. Never in the middle of a word.
2. Write the plan as a list first: seconds, place (`scene.world`), clothes (`scene.outfit`), light, angle, and one short note only where the lists aren't enough. Three or four places are plenty: come back to them, like a real film. Change the angle more often than the place.
3. Leave one or two parts as they were filmed when the contrast helps the story.
4. Make one scene first: `nooi_edit_video` with `scene`, `from`, `to` and `people: true` for filmed people. Show it to the user before the others.
5. For the next scene in the same place, give `same_place_as` the first scene's job id, so the room and the clothes match.
6. Each result is the whole video with those seconds changed, so it lines up by itself: put it above the original at the same time and keep the original's sound.
7. Finish in nooi Studio: one colour look and light grain over everything, captions, music under the voice.
8. Check the face, the hands and the lips at the start and the end of every scene. Drop a scene that changed the person.
