# SUDOSK climbing raffle

A static site: photograph point cards, the points become raffle tickets, draw winners. Records live in the private repository `sudosk-raffle-data`; no names, photos or keys are kept here.

## A new competition

1. Open the site, **Invite helpers > Raffle settings**. If the GitHub token or the Google AI key has expired, make new ones and save them there.
2. **Start a new competition**: give it a name and a year, then choose a card.
   - Same card as an earlier year: pick it from the list.
   - New design: add the empty card (PNG, JPG, PDF or a flat scan). The site finds the boxes, the AI fills in names and points, you correct them.
3. Try it with one filled card, then start. Older competitions stay saved and can be looked at from the settings, read only.

Cards read best when every route has a clear box, circle or table cell, and the card also has printed text (titles, route names) that no other route table shares.

## How a photo is read

- `js/scan.js` finds the printed pattern of the blank card in the photo, then flattens tilted, curled or shadowed paper
- `js/card.js` measures the ink in every box of a card design and lists every reason for doubt; doubtful cards wait for a person
- `js/teach.js`, `js/newcard.js` learn a new design from its blank version
- `js/ai.js` reads the handwritten name and gives a second opinion on odd marks (the private field is blanked first)
- `js/worker.js`, `js/read.js` keep reading in the background; `js/db.js` shared records; `js/scene.js` animation; `js/app.js` pages

A card design is a JSON file (`layouts/<id>.json` plus its picture in the data repository). Competitions are kept in `events/<id>/`; the 2026-2027 raffle is at the top level.
