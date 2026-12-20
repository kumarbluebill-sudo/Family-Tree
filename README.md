# Vamshavali (வம்சாவளி · वंशावली) — family tree maker

Free web app to build a family tree with names, birth dates and photos, in 11 languages:
English, Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia.

## What it does
- Start with yourself, then tap any person to add father, mother, husband/wife, son, daughter, brother or sister.
- Works out relation names automatically (Appa, Amma, Thatha, Paati, Periyappa, Chithappa, Athai, Mama, Periyamma, Chithi, Anna, Thambi, Akka, Thangai, Mamanar, Mamiyar, Machan, Marumagan, Peran, Pethi, Sambandhi, and more), shown from the point of view of whoever is in the centre.
- Two looks: an illustrated big tree (ancestors at the trunk, children in the leaves) or a clean chart.
- The tree always has a full, round crown: 2 people or 200, the tree grows to fit.
- Living tree: gentle sway, rising sun, flying birds, drifting clouds, falling leaves (turned off for people who ask their device for less motion, and paused in downloaded pictures).
- Cards show age (from the birth date); late relatives show their years.
- Two views: one person's own tree, or the whole connected family.
- Photos from the gallery or a live selfie camera (front/back switch), phone or laptop. Selfie tips and a live light meter; dark photos are not used and the person is asked to retake.
- Share sheet: WhatsApp, Facebook, Instagram (phone share sheet; on computers it saves the picture and opens the site).
- Makes a 9:16 MP4 video with free music made in the browser: title, whole tree, then each family one by one (spotlight and name), or just one chosen family. Tree sways, birds fly, leaves fall in the video too.
- Any person can be put in the centre ("Show their tree").
- Download the tree as a PNG picture or share it (WhatsApp etc. on phones).
- Backup / restore as a JSON file. Data is saved in the browser (IndexedDB).
- Installable as a phone app (PWA, works offline).

## Run locally
    npm install
    npm run dev        # development
    npm run build      # production files in dist/

## Put it on a website
`dist/` is a plain static site with relative paths, so it can be uploaded to any folder,
for example `mksolutionsind.com/family-tree/`, or to Vercel / Netlify / Cloudflare Pages (free).

## Later
- Phone app: wrap `dist/` with Capacitor for Play Store / App Store.
- Shared family tree with logins (many relatives editing one tree): add Supabase (Auth + Postgres + Storage for photos).
  The data model (`src/types.ts`: people, parents, spouses) maps straight onto three tables.

## Code map
- `src/graph.ts` relations (parents, children, siblings, who is in a person's tree)
- `src/kinship.ts` relation logic; `src/locales/kin.ts` relation words per language; `src/locales/*.ts` screen text
- `src/scene.ts` tree / chart drawing geometry; `src/video.ts` video maker; `src/Camera.tsx` selfie camera; `src/ShareSheet.tsx` sharing
- `src/layout.ts` tree layout (elkjs layered layout, couples kept side by side)
- `src/TreeView.tsx` the tree picture with pan and zoom
- `src/App.tsx` screens, side panel, export
