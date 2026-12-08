# Lesson design

What made the Arduino and Git primers teach well, written down so the next one does too.

## The shape of a primer

- **5–8 lessons.** Fewer feels thin, and more loses people in a talk. A 6-lesson primer is about a 20–30 minute talk, or 30–45 minutes self-paced.
- **Lesson 1 is "meet the world".** No code runs yet; you introduce the objects with labels. (Arduino: *Meet the board*. Git: *Three places a file lives*.)
- **Each lesson adds one idea** and reuses everything before it. The scene grows: the board stays and the breadboard arrives; the history stays and a branch grows off it.
- **The last lesson reaches outward** to the next thing, such as Serial (talking to a computer) or remotes (talking to other people).

## Titles

Verb phrases, 2–4 words, that say what *the learner does*: *Blink an LED*, *Push a button*, *Branch off*, *Merge it back*, *Undo a commit*. Avoid nouns like "Branches" or "Merging".

## Inside one lesson

| Part | Job | Size |
|---|---|---|
| Summary | the idea, why before how | 2–3 sentences |
| Bullets | what to try, what to notice | exactly 3, each with an icon |
| Code | the real thing, short | 5–12 lines |
| Param chips | the one value worth changing | 1–2 per lesson |
| Scene | the idea made visible | 3–8 labels |
| Run | the payoff: something moves | always |
| Extra tab | the "why" or the gotcha | optional (*Why pull-down?*, *Conflicts*) |

## Principles that worked

- **Show the invisible.** Current flowing, the staging area, where HEAD points: the scene makes visible what a beginner can't see in real life.
- **One changeable value per lesson.** Resistor value, LED colour, branch name. Changing it must change the scene *and* the code, so the link is obvious.
- **Make wrong things visible too.** The Serial lesson's baud mismatch produces garbled text, and the merge lesson shows a conflict. Mistakes teach.
- **Accurate, simplified.** A simulation may leave detail out but must never say something false. (Ohm's-law current in Blink is computed for real. Git hashes are fake but stable and the right length.)
- **Name the real thing, then say what it does.** "ATmega328P runs your code." "The staging area is a waiting room for your next snapshot."
- **The console tells the story.** Step-through lessons print exactly what the real tool prints, so learners recognise it later.

## For presentations specifically

- One lesson is one "slide section". Plan 3–5 minutes each.
- Put the *aha* in the animation: the commit dropping in, or the HEAD tag gliding to the new commit. Pause and let it land.
- Use the Components flyout to "point" at parts instead of a laser pointer: it zooms in and highlights the part.
- Keep code short enough to read from the back of the room (it's 13px; the expand button makes it 15px in a modal).
