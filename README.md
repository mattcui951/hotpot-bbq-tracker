# Hot pot and barbecue tracker

A tracker for hot pot and barbecue restaurants. This is the first step: one working screen with a made-up restaurant.

## What works now

- Rate the made-up restaurant Copper Crane by filling a round pot with your finger: broth, meat, sauce bar and service.
- Type the bill and the number of people to get the price per person, with alcohol taken out.
- Save, close the page, open it again: everything is still there, including a rating you have not saved yet.
- Undo, and delete all test ratings.

Ratings are kept only in the browser on the phone. There is no list of places, map, search, account, photo or offline use yet, and the pictures are plain stand-ins.

## How to run it

You need Node.js.

```
npm install
npm run build
npm run preview
```

Then open `http://<this computer's address>:4631` on a phone on the same home network.
