# Dotchi Pet

[한국어](README.md) · **English**

Raise a **pixel pet** that wanders across your desktop. Feed it, play with it, wash it, take it for walks, collect new friends with gacha, dress it up with hats and accessories, and build **friendship levels** with your friends.
For developers there is a bonus: the pet looks at the `localhost` pages you are building and tells you in a speech bubble about **basics you may have missed** (image alt text, button names, text contrast, keyboard access …).

![Pets wandering the desktop: 26 animals from common to legendary, and the silhouettes of 5 hidden animals you can only meet through gacha](docs/images/hero.svg)

### Preview

The pet runs to a problem it found, tells you what is wrong, and cheers when you fix it. (An illustration of the app's behavior drawn with the real pixel art, not a screen recording.)

<p align="center"><img src="docs/images/gif/inspect.gif" width="400" alt="The pet runs to a problem, shows a speech bubble, and celebrates the fix" /></p>

It grows from egg to baby, adult and legend; the gacha roulette spins and stops; and you can dress it up.

<p align="center"><img src="docs/images/gif/growth.gif" width="520" alt="Egg, baby, adult and legend stages" /></p>
<p align="center"><img src="docs/images/gif/gacha.gif" width="400" alt="The gacha roulette spinning and stopping" /> <img src="docs/images/gif/wardrobe.gif" width="360" alt="Trying on cosmetics one by one" /></p>

> 🐣 **v0.39.0** · Windows 10/11 · macOS (preview) · Free (MIT) · [Get the latest version](https://github.com/junhooo111/dotchi-pet/releases/latest)

<p align="center">
  <a href="https://dotchi-pet.vercel.app"><img src="docs/images/site-rainbow.svg" width="560" alt="Find us on the web — dotchi-pet.vercel.app" /></a>
</p>

### 🌐 Website: [dotchi-pet.vercel.app](https://dotchi-pet.vercel.app)

You can do a lot without installing anything, and even more if you already use the app.

| | Without logging in | After logging in with GitHub |
|---|---|---|
| Browse | Any GitHub user's **public profile** (`dotchi-pet.vercel.app/#/u/name`): the featured pet and the animated card | **My pet** (name, level, hunger, mood, cleanliness) and **my collection**: the animal codex and 5 kinds of cosmetics, today's mission progress |
| Do | **Install guide** for Windows and macOS | **Animal and cosmetic gacha**, the daily ticket, buying and selling in the **auction house**, **friends** (requests, accept, wave, gift a ticket) |
| Compete | | **Rankings** (codex, hidden, pets, top level, pulls, cosmetics) |

The website uses the **same server and the same rules** as the app. What you collect in the app shows up on the web, and what you pull on the web lands in the app. Caring for your pet (petting, feeding, walks) and taking a friend's pet along happen in the app.

## Put your pet on your GitHub profile (1 minute)

Log in with your GitHub account and **your pet moves on your GitHub profile.** It uses GitHub login only (no password), and on any PC with the same account you can keep raising the same collection.

1. Install the app, right-click the pet → **`☁ Log in with GitHub…`** and approve in the browser (first time only).
2. Right-click → **`☁ your name` → `Copy card URL for GitHub profile`**. A line like this is copied:

   ```markdown
   ![Dotchi Pet](https://bqsidhjdxoxtrmmymwej.supabase.co/functions/v1/card?user=YOUR_GITHUB_NAME)
   ```
3. On GitHub, paste it into the `README.md` of **your profile repository** (`yourname/yourname`, a public repo with a README) and save. If this is your first time, see [Creating your profile README](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-github-profile/customizing-your-profile/managing-your-profile-readme).

- The card is **drawn by the server**, so it updates with your latest level and pet even when the app is closed (GitHub caches images for a few minutes).
- The card shows your GitHub name, your pet (with its color, accessory, name, and appearance), and your streak, codex, achievement, fixed-problem, quiz, and tip counts. No email and no currency. The streak is based on the last day the app uploaded its values, so it shows 0 if you do not open the app for more than two days. To hide it, turn off **"Show my name in rankings"** under `🏆 Rankings…` (the card disappears too).

## At a glance

| | |
|---|---|
| What it is | A pet that wanders the screen, hangs from your mouse, and climbs walls. It starts as an egg and grows into a baby, then an adult. Each animal moves at its own pace (a turtle is slow and laid-back, a horse is fast), and birds and winged animals really fly (peacocks, penguins and chicks cannot). Every animal also has its own signature moves (penguins belly-slide, parrots sing) |
| Collecting | Collect 80 animals through gacha from the **Base pack** and the **Ocean pack** (40 each), in 6 rarity grades (Common, Uncommon, Rare, Special, Legendary, Hidden). An egg appears first; tap it and it cracks open, then a roulette spins and stops on your pull (10 hidden animals keep even their names secret) |
| Dressing up | 37 accessories, 12 neck items, 9 effects, 22 props and 7 colors (74 of them come from cosmetic gacha) in 6 rarity grades (headwear and neck items are redrawn at the same pixel size as the animals, and legendary cosmetics (wings, flame and sun crowns, gold and diamond necklaces, the gold color) each animate when worn), earned through achievements or gacha. A closet-style screen lets you try them on |
| Together | Add friends by GitHub username, wave and gift tickets to raise your **friendship level**, and both of you get tickets at every level-up. Buy and sell pets in the auction house, and **hand your pet over to a friend** while you are away |
| Platforms | **Windows 10/11 (64-bit)**, macOS (preview) |
| Requirements | Just install it (no admin rights, no Node.js) |
| Internet | Not needed unless you log in (only used to check for updates and news). Gacha and rankings need login |
| Account (optional) | Log in with GitHub to keep the same collection on any PC, see rankings, and use the profile card. Everything still works without logging in |
| Language | Korean and English. Pick in Settings (default follows your PC) |

## Install

### Windows

1. Download `Dotchi-Pet-Setup-<version>.exe` from the **[Releases page](https://github.com/junhooo111/dotchi-pet/releases/latest)**. (`.blockmap` and `latest.yml` are for auto-update; you do not need them.)
2. Double-click it. It installs without a setup window and the pet appears when it finishes. No admin rights are needed, and shortcuts are added to the Start menu and desktop.
3. **If "Windows protected your PC" appears**: this personal project does not have a code-signing certificate yet (see [Code signing policy](#code-signing-policy)). Click **`More info`** → **`Run anyway`**.

### Code signing policy

Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org). (The application is being prepared, so versions before approval are unsigned and show the warning above. The Windows installer is built only on GitHub Actions.)

- **Committers and reviewers / Approvers**: [@junhooo111](https://github.com/junhooo111) (repository maintainer)
- **Privacy policy**: [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md#privacy-policy). Unless you log in, this program does not transfer information to other networked systems that you did not request. See [Privacy and safety](#privacy-and-safety).
- Full policy: [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md)

### macOS (preview)

1. Download the file for your Mac: Apple Silicon (M1 and later) = `...-mac-arm64.zip`, Intel = `...-mac-x64.zip`.
2. Unzip and move `Desktop Tamagotchi.app` to **Applications**.
3. If it is blocked the first time, run this in Terminal and then **right-click → Open**:

```
xattr -cr "/Applications/Desktop Tamagotchi.app"
```

It is unsigned, so this step is needed. New versions are downloaded by the app and applied when you quit. **The macOS build has not been verified on a real Mac**, so it may not work. Please tell us if anything looks wrong.

### Uninstall and data

- Uninstall: Windows `Settings ▸ Apps ▸ Installed apps` → remove `Dotchi Pet`.
- Pet data lives in `%APPDATA%\desktop-tamagotchi` (on Mac `~/Library/Application Support/desktop-tamagotchi`) and **survives uninstalling and reinstalling.** To start over, quit the app and delete that folder.
- To build the installer yourself, see the [developer docs](docs/development.md).

## Getting started

1. After installing, an **egg** appears. (An icon also appears in the tray at the bottom right; press `^` if you cannot see it.)
2. **Click (pet)** the egg and it warms up, **hatching after about 10 clicks**. Which animal appears is random only the first time.
3. A baby wanders the screen. Click to pet it, and **right-click** to feed it and play.
4. In `🎟 Gacha…` use the **3 starter tickets** for your first pull. Take pulled animals out to raise them in `My pets…`.
5. To have the pet appear every time you turn on your PC, right-click → **`Launch at login`**.

### Controls

| What you want | How |
|---|---|
| Pet it | **Click** the pet (it works once per 30 seconds; for an egg once per 5 seconds) |
| Open the menu | **Right-click** the pet or the tray icon |
| Move it | **Drag** the pet and drop it; it falls to the floor |
| See its status | Right-click → the header at the top of the menu (name, level, bars) |
| Quit | Right-click → `Quit` |

Clicks on the transparent part around the pet **pass straight through to the window below**, so it does not get in your way.

## Caring for your pet

| Action | Result | Gain |
|---|---|---|
| Pet (click) | Hearts float up | Mood +3, XP +1 |
| Feed | It eats in front of you; it will not eat when full (90+) | Fullness +30, XP +5 |
| Play | It hops or rolls; it will not play when too hungry (under 15) | Mood +25, XP +8 |
| **Wash** | Soap bubbles pile up | Cleanliness full, mood +5, XP +4 |
| **Take a walk** | It **follows your mouse** for 1 to 2 minutes, then sits and rests for 2 minutes | Mood +15, XP +6 when done. You can stop midway with **End walk** in the menu (no reward, no rest) |
| **Let it play alone** | It only plays near where you right-clicked (about 220px). Release with `Let it roam freely` | Resets on restart |

## Growth and levels

| Stage | Condition |
|---|---|
| 🥚 Egg | Under 20 XP. It bounces; you can only pet it |
| 🐣 Baby | 20 XP up to level 5 |
| 🐾 Adult | Level 5 or higher (160 XP) |
| ✨ Legend | **Legendary and Hidden animals only** evolve once more at level 10, with a golden shimmer |

### XP needed per level

Up to level 10 the XP needed grows with each level (level 5 starts at 160 XP, level 10 at 810). **From level 10 on, every level needs the same 190 XP**, so high levels stay worth chasing (level 20 starts at 2,710 XP, level 50 at 8,410).

An animal from gacha comes out as a **baby**, not an egg. Rank colors change every 10 levels (Newbie, Skilled, Veteran, Master, Grandmaster, Mythic).

## Collecting animals: gacha and My pets

Right-click → **`🎟 Gacha…`** (pulling only) and **`My pets…`** (see and switch your animals) are separate windows. Animals come **only from gacha**. Pulled animals gather in `My pets` and you **take out one** to raise; the others have their time stopped. Animals you have met are recorded in `Codex & records…` and **stay there even after you sell them or use them for fusion or feeding.**

### The egg and the roulette

When you pull an animal or a cosmetic, an **egg appears first.** Tap it and it cracks open, then a strip of cells **spins sideways.** It slows down, hesitates between two cells for a moment, then settles on one (about 5 seconds).

- The egg's **glow** hints at the grade: a plain egg means Common or better, **blue** Rare or better, **purple** Special or better, **orange** Legendary or better, and **rainbow** a guaranteed Hidden. It is not limited to that grade: a higher one can come out at a low chance (the glow is never higher than the result).
- The result is **decided first by the server according to the odds**; the roulette only shows it landing in the center.
- Passing cells are not `???` but **slightly darkened animals**, and they glow in their grade color (Common white, Uncommon green, Rare blue, Special purple, Legendary orange, Hidden rainbow), so you can see high grades flying by.
- The result reads like **"Fox appeared! (Common)"** with the grade name in color. Hidden shimmers in rainbow.
- With Windows "Animation effects" turned off, the roulette finishes almost at once.

### 80 animals in 6 grades

Animals are split into the **Base pack (40)** and the **Ocean pack (40)**; pick a pack at the top of the gacha window (its representative animals act out their own behaviors and the pack's animal list is shown). Every animal has a **grade**, and each grade has its own odds; animals inside the same grade share it equally. Hidden animals keep their looks and names secret until you pull them (shown as `???`). The pictures below are the Base pack.

<img src="docs/images/grades/common-en.svg" height="22" alt="Common">

| | | | | | | |
|---|---|---|---|---|---|---|
| <img src="docs/images/animals/rabbit.svg" width="56" alt="Rabbit"><br>Rabbit | <img src="docs/images/animals/cat.svg" width="56" alt="Cat"><br>Cat | <img src="docs/images/animals/dog.svg" width="56" alt="Puppy"><br>Puppy | <img src="docs/images/animals/chick.svg" width="56" alt="Chick"><br>Chick | <img src="docs/images/animals/duck.svg" width="56" alt="Duck"><br>Duck | <img src="docs/images/animals/fox.svg" width="56" alt="Fox"><br>Fox | <img src="docs/images/animals/mouse.svg" width="56" alt="Mouse"><br>Mouse |

<img src="docs/images/grades/uncommon-en.svg" height="22" alt="Uncommon">

|  |  |  |  |  |  |  |  |
|---|---|---|---|---|---|---|---|
| <img src="docs/images/animals/hamster.svg" width="56" alt="Hamster"><br>Hamster | <img src="docs/images/animals/bear.svg" width="56" alt="Bear"><br>Bear | <img src="docs/images/animals/pig.svg" width="56" alt="Pig"><br>Pig | <img src="docs/images/animals/squirrel.svg" width="56" alt="Squirrel"><br>Squirrel | <img src="docs/images/animals/hedgehog.svg" width="56" alt="Hedgehog"><br>Hedgehog | <img src="docs/images/animals/deer.svg" width="56" alt="Deer"><br>Deer | <img src="docs/images/animals/cow.svg" width="56" alt="Cow"><br>Cow | <img src="docs/images/animals/goat.svg" width="56" alt="Goat"><br>Goat |

<img src="docs/images/grades/rare-en.svg" height="22" alt="Rare">

|  |  |  |  |  |  |  |  |
|---|---|---|---|---|---|---|---|
| <img src="docs/images/animals/owl.svg" width="56" alt="Owl"><br>Owl | <img src="docs/images/animals/sheep.svg" width="56" alt="Sheep"><br>Sheep | <img src="docs/images/animals/otter.svg" width="56" alt="Otter"><br>Otter | <img src="docs/images/animals/alpaca.svg" width="56" alt="Alpaca"><br>Alpaca | <img src="docs/images/animals/parrot.svg" width="56" alt="Parrot"><br>Parrot | <img src="docs/images/animals/raccoon.svg" width="56" alt="Raccoon"><br>Raccoon | <img src="docs/images/animals/wolf.svg" width="56" alt="Wolf"><br>Wolf | <img src="docs/images/animals/horse.svg" width="56" alt="Horse"><br>Horse |

<img src="docs/images/grades/special-en.svg" height="22" alt="Special">

| | | | | | | | |
|---|---|---|---|---|---|---|---|
| <img src="docs/images/animals/panda.svg" width="56" alt="Panda"><br>Panda | <img src="docs/images/animals/redpanda.svg" width="56" alt="Red panda"><br>Red panda | <img src="docs/images/animals/arcticfox.svg" width="56" alt="Arctic fox"><br>Arctic fox | <img src="docs/images/animals/peacock.svg" width="56" alt="Peacock"><br>Peacock | <img src="docs/images/animals/lion.svg" width="56" alt="Lion"><br>Lion | <img src="docs/images/animals/koala.svg" width="56" alt="Koala"><br>Koala | <img src="docs/images/animals/kangaroo.svg" width="56" alt="Kangaroo"><br>Kangaroo | <img src="docs/images/animals/tiger.svg" width="56" alt="Tiger"><br>Tiger |

<img src="docs/images/grades/legend-en.svg" height="22" alt="Legendary">

|  |  |  |  |
|---|---|---|---|
| <img src="docs/images/animals/dragon.svg" width="56" alt="Dragon"><br>Dragon | <img src="docs/images/animals/unicorn.svg" width="56" alt="Unicorn"><br>Unicorn | <img src="docs/images/animals/kumiho.svg" width="56" alt="Nine-tailed fox"><br>Nine-tailed fox | <img src="docs/images/animals/griffin.svg" width="56" alt="Griffin"><br>Griffin |

<img src="docs/images/grades/hidden-en.svg" height="22" alt="Hidden">: 5 animals whose names and looks are secret <img src="docs/images/animals/hidden-1.svg" width="40" alt=""> <img src="docs/images/animals/hidden-2.svg" width="40" alt=""> <img src="docs/images/animals/hidden-3.svg" width="40" alt=""> <img src="docs/images/animals/hidden-4.svg" width="40" alt=""> <img src="docs/images/animals/hidden-5.svg" width="40" alt="">

### Ocean pack (40)

40 sea and shore animals (the turtle and the penguin live here too). Legendary and hidden ones evolve once more like the Base pack, get a glowing aura, and have their own special moves.

| Grade | Animals |
|---|---|
| <img src="docs/images/grades/common-en.svg" height="22" alt="Common"> | Turtle, Seagull, Crab, Hermit crab, Small fish, Starfish, Seahorse |
| <img src="docs/images/grades/uncommon-en.svg" height="22" alt="Uncommon"> | Seal, Pelican, Squid, Pufferfish, Clownfish, Shrimp, Sea urchin, Stingray |
| <img src="docs/images/grades/rare-en.svg" height="22" alt="Rare"> | Sea lion, Marine iguana, Albatross, Dumbo octopus, Jellyfish, Crayfish, Lionfish, Anglerfish |
| <img src="docs/images/grades/special-en.svg" height="22" alt="Special"> | Penguin, Walrus, Dolphin, Shark, Manta ray, Narwhal, Blue-ringed octopus, Axolotl |
| <img src="docs/images/grades/legend-en.svg" height="22" alt="Legendary"> | Blue whale, Kraken, Sea dragon, Orca |
| <img src="docs/images/grades/hidden-en.svg" height="22" alt="Hidden"> | Leviathan, Hippocampus, Aspidochelon, Megalodon, Ammonite |

### Odds

The odds are the same **in each pack**.

| Grade (color) | Animals | Odds each | Grade total |
|---|---|---|---|
| <img src="docs/images/grades/common-en.svg" height="22" alt="Common"> | 7 | about 7.14% | 50% |
| <img src="docs/images/grades/uncommon-en.svg" height="22" alt="Uncommon"> | 8 | 3% | 24% |
| <img src="docs/images/grades/rare-en.svg" height="22" alt="Rare"> | 8 | about 1.88% | 15% |
| <img src="docs/images/grades/special-en.svg" height="22" alt="Special"> | 8 | about 0.88% | 7% |
| <img src="docs/images/grades/legend-en.svg" height="22" alt="Legendary"> | 4 | 0.75% | 3% |
| <img src="docs/images/grades/hidden-en.svg" height="22" alt="Hidden"> | 5 | 0.2% | 1% |

- **Pity** (counted separately per pack): if no Legendary appears, the 50th pull always gives one (Hidden has no pity and only comes at its low odds). The counter resets when a Legendary or Hidden appears. The gacha window shows how many pulls are left.
- Adding animals never changes a grade's total, only the per-animal odds inside that grade (for example Uncommon has 7 animals now, so each one is rarer than before).
- **A duplicate** becomes a separate animal. Even within the same species, each one has its own XP, level and nickname.
- An animal pull costs **3 tickets**; a cosmetic pull costs **2**. When logged in, the odds and results are decided by the **server**.

### How to get tickets

| Way | Amount |
|---|---|
| Starter gift | 3 on first launch |
| Check-in | 1 on the first launch each day |
| Leave it running | 1 per 6 hours of running (up to 1 a day) |
| Care | 1 per 25 petting, feeding, playing, washing, or walks |
| Level up | 2 at levels 5, 10, 15… and 1 at levels 8, 13, 18… (per animal) |
| Update gift | 2 the first time you launch a new version |
| Gift box | A gift box comes 2 to 3 times a day, with a 15% chance of 1 ticket |
| **Friends** | **Both of you** get tickets when your friendship level goes up (1 to 5 at levels 2 to 10, at most 100 in your lifetime). You can also **gift** 1 ticket to a friend → [Friends](#friends-and-friendship-levels) |

### My pets window

Right-click → **`My pets…`**. Every animal you own gets **its own row** (even within the same species): **the one you are raising comes first**, then the rest in your chosen order, each with level, stage, XP, nickname, and a grade tag. You can **search** by name or species, **filter** by grade and lock state, and **sort** by level, XP, grade, date obtained, name or species. **`✏ Name`** changes that one animal's nickname (up to 12 characters; saved per animal and synced to the server, so other PCs show it too). **`🔒 Lock`** keeps an animal out of the auction house (and out of the upcoming fusion and feeding); the server enforces it. Level-up ticket rewards are given once **per animal**. **`Take out`** saves the current animal's state and puts it to rest. Names are set in [Customize](#customize). **Pull history** (in the gacha window) shows your last 100 pulls, and each animal's best level and stage are synced to the server every 5 minutes so the website stays current.

Each animal's portrait shows **the cosmetics it is wearing**, and every card moves: standing still, sitting, sleeping, eating or playing.

### Gift box

A few times a day the pet stops what it is doing, **runs to the center of the monitor you are looking at**, and waits holding a gift box. Click the box to open it: it may hold a ticket, XP, or poop (no prize). If you do not click it, the box disappears after 5 minutes.

### Auction house and game money (logged-in players)

When logged in you can buy and sell pets with other players. Right-click → **`Online` tab → `🏪 Auction house…`**

- **Game money** is separate from tickets. You use it in the auction house and can also **buy tickets** with it. It cannot be cashed out.
- **Buying tickets**: in the `Tickets` tab of the auction house, **1 ticket = 100 game money**, with **no daily limit** (1 to 1,000 at a time; an animal pull costs 3 tickets and a cosmetic pull 2). The server sets the price. The web auction house works too.
- **How to earn it** (amounts and daily caps are set by the server):
  - Care: 5 per 10 care actions (up to 100 a day)
  - Achievements: 30 each (up to 300 a day)
  - **GitHub contributions**: 5 each (up to 100 a day), plus 🍖 1 XP treat per 3 contributions (up to 10 a day; give it to any pet in the Growth window for 100 XP each)
  - **Learning**: card confirmation 10, quiz bonus 5, fixing a problem 20, reading an FE tip 2 (up to 150 a day)
- **Buying**: pets for sale are listed cheapest first; buying makes it yours immediately.
- **Selling**: list a pet from the `Sell my pets` tab at a price from 1 to 1,000,000. When it sells you receive the **full price with no fee**. You can remove a listing with `Remove`. You can sell even your last pet (you will have no pet to raise, but it stays in your codex, and you can meet it again through gacha or the auction house).
- **Cosmetics**: only the **63 cosmetics you can only get from gacha** can be sold. The 11 that achievements can also unlock cannot. You can also **gift a cosmetic** to a friend with `🎀 Gift a cosmetic` in the Friends window (3 a day, +5 friendship; +10 if friends trade).
- **Sale alerts**: when one of your pets sells, the pet tells you who bought it and for how much (checked every 5 minutes). Grades are shown in listings too.
- GitHub contributions are checked right after login and every hour (`☁ your name` → `Check GitHub contributions now`). It uses the GitHub contribution calendar, so pull requests and issues count too.

## Daily missions

When logged in you get four missions each day (the day changes at midnight Korea time). Right-click → **`Online` tab → `Daily missions`** shows your progress.

| Mission | Goal |
|---|---|
| Pet it | 3 times |
| Care (feed, play, wash, stroll) | 5 times |
| Read an FE tip | 1 |
| With a friend (wave, gift, walk) | 1 time |

Finish all four for **1 ticket**, with streak bonuses (+1 on day 3, +2 on day 7, +3 every 7 days from day 14). Once a day; the server decides the amount.

## Friends and friendship levels

When logged in you can become **friends** with other players. Right-click → **`Online` tab → `👥 Friends…`** (a number badge appears when you have incoming requests).

### Making friends

1. Type your friend's **GitHub username** at the top and press `Send request`. They must have logged in to this app at least once.
2. When they **accept** under `Requests received`, you are friends. If you both send a request, you become friends right away.
3. Use `Cancel request` for sent requests, `Decline` for incoming ones, and `Remove friend` for friends.
4. The pet tells you in a speech bubble about new requests and new friends (checked every 5 minutes).

### Friendship level

Each friend has a **friendship Lv** (1 to 10) with a level badge (its color changes as it rises), a progress bar to the next level, and the number of days together.

| Way to raise it | Friendship |
|---|---|
| **👋 Wave** | Once a day each. +3, +1 more per 30 days of friendship (up to +3 more), and +2 if you both wave the same day |
| **🎟️ Gift a ticket** | Sending 1 ticket gives +5 (you are asked once more before it is sent). Once per friend per day, and three times a day in total. The sender's pet gets +30 XP, and the receiver's pet **brings a gift box to the middle of the screen** to tell them |
| **🏪 Auction trade** | +10 when friends trade a pet |
| **🐾 Take along** | +3 once an hour (up to 6 a day) |
| **🎀 Gift a cosmetic** | +5, up to 3 a day |

### 🐾 Taking a friend's pet along

Press **`🐾 Take along`** on a friend's card and their featured pet follows your pet at **half size** (one friend at a time). No consent is needed from the friend; only the species, level and look (props included) are read.

- While together, **once an hour** (up to 6 a day): +6 XP for your pet, +6 XP for the friend's pet (collected when they open the app) and +3 friendship. The server decides the amounts and the count.
- The pet hides while yours climbs a wall or hangs from the mouse.
- Turn it off under `Settings → Friend pet` (the bonus stops too), or press `🐾 Send home` on the friend's card.

- A pair can earn at most **40** friendship a day (anti-abuse).
- **Friend news**: your pet tells you when a friend gets a Legendary or Hidden animal or cosmetic (checked every 5 minutes; animal names stay secret, only the grade is shown).
- Friendship needed per level: 0 · 20 · 60 · 120 · 200 · 320 · 480 · 700 · 1000 · 1400.
- **Both of you get tickets at every level-up**: Lv2 and 3 = 1, Lv4 to 6 = 2, Lv7 and 8 = 3, Lv9 = 4, Lv10 = 5. Each level pays once, and one person can receive at most **100** tickets from friend levels in total.
- Your friend's featured pet (species and level) shows on their card.
- There are achievements too: **First friend, Friend collector (3 friends), Best buddies (Lv3), Close friends (Lv5), Soul mates (Lv10)**.
- You can have up to 20 sent requests at once, and friends plus requests together are capped at 100.

## Pet-sitting

When you will be away for a while, a friend can look after your pet. Open the Friends window (`Online` tab → `👥 Friends…`); each friend's card has two buttons.

- **🏠 Hand over my pet**: you ask them to look after it.
- **🤝 Offer to look after it**: you offer to look after theirs.

It starts when the other person **accepts** (a request that nobody accepts within 24 hours disappears). Only friends can do it, and an egg or a pet that is already handed over cannot. There is no fixed length: it ends when the owner presses `Bring back` or the sitter presses `Stop`.

| | Owner | Sitter |
|---|---|---|
| What happens | Your pet **goes on a trip**. A small pixel "On a trip" sign stands where it was | In the Friends window you see the pet's **level and fullness, mood, cleanliness** and can pet, feed, play and wash it |
| What is visible | Care count and state while it is away | The pet's name, species and look stay **hidden** (level and state only) |
| Benefit | Your pet does not starve or get dirty | Each care gives your own pet +3 XP (up to 40 a day) and +2 friendship with the owner. **Caring for over 6 hours (3 or more cares) earns 1 ticket** |

- While it is away, actions on that pet on your PC (feeding, selling, renaming) are blocked. Logging in on another PC shows the same sign.
- When it returns, your pet says hello, and the state and XP from the care are merged into your pet. **Your save files are always backed up before merging** (`userData/backups`).
- The ticket reward is limited to once per 7 days for the same owner–sitter pair, plus a daily cap (the server decides).
- The pet's state while it is away is calculated by the server. Design and reasons: [docs/pet-sitting-design.md](docs/pet-sitting-design.md) (Korean).

## Fusion and feeding

Two ways to put spare animals and cosmetics to use. **You need to be logged in** (the server decides everything).

### Fusion: 3 of a grade → 1 of the next grade

Right-click → `My pet` tab → **`Fusion…`**. On the `🐾 Fuse pets` tab pick 3 pets of the same grade, on `👗 Fuse cosmetics` 3 cosmetics of the same grade, and place them on the altar (you see exactly what you placed). Below it shows the **next grade, success chance and failures in a row**; press `🔨 Fuse`, confirm, and the 3 are pulled into the center with an animation before the result appears (a colored glow and sparkles on success, smoke on failure).

| Materials | Result | Chance |
|---|---|---|
| Common | Uncommon | 80% |
| Uncommon | Rare | 60% |
| Rare | Special | 40% |
| Special | Legendary | 20% |
| Legendary | Hidden | 10% |

- **The 3 materials are gone, but if it fails a random animal (cosmetic) of the same grade comes out instead.** So a failure costs you 2 in the end. You are asked to confirm first.
- **Guaranteed**: after **4 failures in a row on a grade, the next (5th) try always succeeds**. The screen shows how many you have failed.
- The result is **random** within the next grade. An animal starts as a newborn; a cosmetic is one you **do not own yet** (if you already own the whole grade, it is refused before using materials).
- Locked animals and animals listed in the auction house cannot be materials. **The animal you are raising can be used (even your last one)**; the animal you get takes its place as the one you raise. An animal that is away with a friend cannot be used. Cosmetics must come from gacha, must not be worn, and achievement ones are excluded. Cosmetics have no Hidden grade, so they go up to Legendary.

### Feeding: turn animals into XP

Pick animals (1 to 20 at a time), choose a `Feed to` target, then `🍖 Feed`. The fed animals are gone and the target gets **60% of each fed animal's XP plus a grade bonus** (the rest is lost).

| Fed animal grade | Common | Uncommon | Rare | Special | Legendary | Hidden |
|---|---|---|---|---|---|---|
| Grade bonus | 10 | 20 | 40 | 80 | 160 | 320 |

- Example: feeding a Common with 200 XP gives 130 (= 200 × 0.6 + 10).
- The bar previews the XP and level change. If the target levels up it also earns that animal's level-up tickets.
- Locked animals and listed animals cannot be fed. The animal you are raising can be fed to another (then the raised animal changes). Feeding needs a target, so you cannot feed with only one animal.

Details and reasons: [docs/fusion-feed.md](docs/fusion-feed.md) (Korean).

## Passives

The **level of the pet you are raising** gives your account small effects. Switch the pet you raise and the effects follow that pet's level.

| Step | Raised pet's level | Effects (cumulative) |
|---|---|---|
| Skilled | 10+ | Feeding efficiency +2%p (60% → 62%) |
| Veteran | 20+ | Fusion success +2%p |
| Master | 30+ | Gift box ticket chance +3%p (15% → 18%) |
| Grandmaster | 40+ | Feeding efficiency +2%p more (64%), fusion success +2%p more (+4%p total) |
| Legend | 50+ | Gift box ticket chance +3%p more (+6%p total) |

- The server calculates feeding and fusion with your raised pet's level (the app syncs its XP right before feeding or fusing). The Fusion window shows the boosted chance, e.g. `Success chance 42% (passive +2%p)`.
- The top of the **Growth window** shows your current step, the effects you get, and the next step.
- The effects are deliberately small. Existing rules such as the guaranteed 5th try are unchanged.

## Customize

Right-click → **`My pet` tab → `Customize…`**. The **preview and name field stay pinned at the top** while the list below scrolls, so you always see what your pet is wearing. Everything appears as closet tiles, each showing **your pet wearing it**, with a **grade-colored line** under each tile. Hats sit on top of the head **in the adult form too**. You can name your pet there, and **names you give are never translated**.

- **Saved per animal**: every animal remembers its own color, accessory, neck item, effect and prop. When you switch animals, it wears what it wore last (an animal you never dressed starts bare). The profile card uses the look of the animal you chose for it. (After updating, what you were wearing becomes the look of the animal you are raising.)
- **Color** (7): Pastel / Deep / Mono / Sepia / Sakura / Ocean / Golden. Body color only. **Sakura** is free for everyone from the start.
- **Accessories** (37): hats, glasses, wings and more. Achievements unlock some, and the rest come only from cosmetic gacha.
- **Neck items** (11): Bell collar, Scarf, Bow tie, Pearl necklace, Star necklace, Gold chain, Daisy chain, Necktie, Medal, Rainbow scarf, Diamond necklace.
- **Effects** (9): Sparkles, Hearts, Music notes, Snowflakes, Flame aura, Bubbles, Petals, Electric sparks, Starlight aura. They **move** in two steps every 0.45 seconds (snow and petals drift down, hearts and bubbles float up). The flame aura and the starlight aura wrap around your pet's outline.
- **Props** (17): Ball, Bone, Fish, Balloon, Flower pot, Butterfly, Lantern, Dragon egg, Ball of yarn, Kite, Snowman, Rain cloud, Lollipop, Umbrella, Mushroom, Trophy, Crystal ball. Pull-only and tradable. Ground props bounce in front of your pet; the others float at head height. They hide while your pet climbs a wall or hangs from the mouse.

### 🎄 Christmas event (Dec 2, noon KST – Dec 26)

Log in during the event and you automatically receive **one limited cosmetic per day**: Christmas tree, gift box, Rudolph, Santa Claus and Christmas snowman (5 props) plus the Christmas scarf (neck item). All 6 come only from the event, with no gacha or trading.

### Cosmetic gacha and grades

A cosmetic pull costs **2 tickets**, and cosmetics have the same **6 grades** as animals (Common, Uncommon, Rare, Special, Legendary, Hidden). 74 cosmetics can come out of gacha (6 achievement-only accessories are excluded): 31 accessories, 6 colors, 11 neck items, 9 effects and 17 props. Every one of them is listed below by grade.

- **Only items you do not own come out.** Nothing repeats, and once you own all of them you cannot pull more.
- A grade is chosen first **among the grades that still have items you do not own** (Common 50 · Uncommon 24 · Rare 15 · Special 7 · Legendary 3 · Hidden 1), then one item of that grade. Once you finish a grade, the rest share the odds.
- **Pity**: if no Legendary appears, the 25th pull always gives an unowned Legendary (unless you own them all).
- The roulette spins here too: passing cells glow in their grade color, and the result reads like **"Got Witch hat! (Rare)"**. Legendary and Hidden results show an **animated aura**.
- **Special and above** get extra **1-pixel detail** (bright and dark faces, gem sparkles, sparks).

**<img src="docs/images/grades/common-en.svg" height="22" alt="Common">** (12)

|  |  |  |  |  |  |  |  |
|---|---|---|---|---|---|---|---|
| <img src="docs/images/accessories/ribbon.svg" width="56" alt="Ribbon"><br>Ribbon | <img src="docs/images/accessories/sprout.svg" width="56" alt="Sprout"><br>Sprout | <img src="docs/images/accessories/flower.svg" width="56" alt="Flower"><br>Flower | <img src="docs/images/accessories/cap.svg" width="56" alt="Cap"><br>Cap | <img src="docs/images/accessories/beret.svg" width="56" alt="Beret"><br>Beret | <img src="docs/images/accessories/beanie.svg" width="56" alt="Beanie"><br>Beanie | <img src="docs/images/accessories/bandana.svg" width="56" alt="Bandana"><br>Bandana | <img src="docs/images/accessories/strawhat.svg" width="56" alt="Straw hat"><br>Straw hat |
| <img src="docs/images/accessories/nightcap.svg" width="56" alt="Nightcap"><br>Nightcap | <img src="docs/images/necks/bell.svg" width="56" alt="Bell collar"><br>Bell collar | <img src="docs/images/necks/scarf.svg" width="56" alt="Scarf"><br>Scarf | <img src="docs/images/necks/daisychain.svg" width="56" alt="Daisy chain"><br>Daisy chain |  |  |  |  |

**<img src="docs/images/grades/uncommon-en.svg" height="22" alt="Uncommon">** (19)

|  |  |  |  |  |  |  |  |
|---|---|---|---|---|---|---|---|
| <img src="docs/images/accessories/partyhat.svg" width="56" alt="Party hat"><br>Party hat | <img src="docs/images/accessories/glasses.svg" width="56" alt="Sunglasses"><br>Sunglasses | <img src="docs/images/accessories/chef.svg" width="56" alt="Chef hat"><br>Chef hat | <img src="docs/images/accessories/santa.svg" width="56" alt="Santa hat"><br>Santa hat | <img src="docs/images/accessories/cowboy.svg" width="56" alt="Cowboy hat"><br>Cowboy hat | <img src="docs/images/accessories/headphones.svg" width="56" alt="Headphones"><br>Headphones | <img src="docs/images/accessories/sailor.svg" width="56" alt="Sailor hat"><br>Sailor hat | <img src="docs/images/accessories/graduation.svg" width="56" alt="Graduation cap"><br>Graduation cap |
| <img src="docs/images/variants/pastel.svg" width="56" alt="Pastel color"><br>Pastel color | <img src="docs/images/variants/sepia.svg" width="56" alt="Sepia color"><br>Sepia color | <img src="docs/images/necks/bowtie.svg" width="56" alt="Bow tie"><br>Bow tie | <img src="docs/images/necks/necktie.svg" width="56" alt="Necktie"><br>Necktie | <img src="docs/images/effects/sparkles.svg" width="56" alt="Sparkles"><br>Sparkles | <img src="docs/images/effects/hearts.svg" width="56" alt="Hearts"><br>Hearts | <img src="docs/images/effects/bubbles.svg" width="56" alt="Bubbles"><br>Bubbles | <img src="docs/images/props/ball.svg" width="56" alt="Ball"><br>Ball |
| <img src="docs/images/props/bone.svg" width="56" alt="Bone"><br>Bone | <img src="docs/images/props/yarn.svg" width="56" alt="Ball of yarn"><br>Ball of yarn | <img src="docs/images/props/lollipop.svg" width="56" alt="Lollipop"><br>Lollipop |  |  |  |  |  |

**<img src="docs/images/grades/rare-en.svg" height="22" alt="Rare">** (17)

|  |  |  |  |  |  |  |  |
|---|---|---|---|---|---|---|---|
| <img src="docs/images/accessories/witch.svg" width="56" alt="Witch hat"><br>Witch hat | <img src="docs/images/accessories/halo.svg" width="56" alt="Halo"><br>Halo | <img src="docs/images/accessories/pirate.svg" width="56" alt="Pirate hat"><br>Pirate hat | <img src="docs/images/accessories/knight.svg" width="56" alt="Knight helmet"><br>Knight helmet | <img src="docs/images/accessories/tophat.svg" width="56" alt="Top hat"><br>Top hat | <img src="docs/images/accessories/viking.svg" width="56" alt="Viking helmet"><br>Viking helmet | <img src="docs/images/variants/deep.svg" width="56" alt="Deep color"><br>Deep color | <img src="docs/images/necks/pearl.svg" width="56" alt="Pearl necklace"><br>Pearl necklace |
| <img src="docs/images/necks/medal.svg" width="56" alt="Medal"><br>Medal | <img src="docs/images/effects/notes.svg" width="56" alt="Music notes"><br>Music notes | <img src="docs/images/effects/snow.svg" width="56" alt="Snowflakes"><br>Snowflakes | <img src="docs/images/effects/petals.svg" width="56" alt="Petals"><br>Petals | <img src="docs/images/props/fish.svg" width="56" alt="Fish"><br>Fish | <img src="docs/images/props/balloon.svg" width="56" alt="Balloon"><br>Balloon | <img src="docs/images/props/kite.svg" width="56" alt="Kite"><br>Kite | <img src="docs/images/props/umbrella.svg" width="56" alt="Umbrella"><br>Umbrella |
| <img src="docs/images/props/mushroom.svg" width="56" alt="Mushroom"><br>Mushroom |  |  |  |  |  |  |  |

**<img src="docs/images/grades/special-en.svg" height="22" alt="Special">** (14)

|  |  |  |  |  |  |  |  |
|---|---|---|---|---|---|---|---|
| <img src="docs/images/accessories/crown.svg" width="56" alt="Crown"><br>Crown | <img src="docs/images/accessories/devil.svg" width="56" alt="Devil horns"><br>Devil horns | <img src="docs/images/accessories/unicornhorn.svg" width="56" alt="Unicorn horn"><br>Unicorn horn | <img src="docs/images/accessories/tiara.svg" width="56" alt="Tiara"><br>Tiara | <img src="docs/images/accessories/laurel.svg" width="56" alt="Laurel wreath"><br>Laurel wreath | <img src="docs/images/variants/mono.svg" width="56" alt="Mono color"><br>Mono color | <img src="docs/images/variants/ocean.svg" width="56" alt="Ocean color"><br>Ocean color | <img src="docs/images/necks/starpendant.svg" width="56" alt="Star necklace"><br>Star necklace |
| <img src="docs/images/necks/rainbowscarf.svg" width="56" alt="Rainbow scarf"><br>Rainbow scarf | <img src="docs/images/effects/electric.svg" width="56" alt="Electric sparks"><br>Electric sparks | <img src="docs/images/props/pot.svg" width="56" alt="Flower pot"><br>Flower pot | <img src="docs/images/props/butterfly.svg" width="56" alt="Butterfly"><br>Butterfly | <img src="docs/images/props/snowman.svg" width="56" alt="Snowman"><br>Snowman | <img src="docs/images/props/trophy.svg" width="56" alt="Trophy"><br>Trophy |  |  |

**<img src="docs/images/grades/legend-en.svg" height="22" alt="Legendary">** (12)

|  |  |  |  |  |  |  |  |
|---|---|---|---|---|---|---|---|
| <img src="docs/images/accessories/wings.svg" width="56" alt="Wings"><br>Wings | <img src="docs/images/accessories/flamecrown.svg" width="56" alt="Flame crown"><br>Flame crown | <img src="docs/images/accessories/sunburst.svg" width="56" alt="Sunburst crown"><br>Sunburst crown | <img src="docs/images/variants/gold.svg" width="56" alt="Golden color"><br>Golden color | <img src="docs/images/necks/goldchain.svg" width="56" alt="Gold chain"><br>Gold chain | <img src="docs/images/necks/diamond.svg" width="56" alt="Diamond necklace"><br>Diamond necklace | <img src="docs/images/effects/flameaura.svg" width="56" alt="Flame aura"><br>Flame aura | <img src="docs/images/effects/starlight.svg" width="56" alt="Starlight aura"><br>Starlight aura |
| <img src="docs/images/props/lantern.svg" width="56" alt="Lantern"><br>Lantern | <img src="docs/images/props/dragonegg.svg" width="56" alt="Dragon egg"><br>Dragon egg | <img src="docs/images/props/cloud.svg" width="56" alt="Rain cloud"><br>Rain cloud | <img src="docs/images/props/crystalball.svg" width="56" alt="Crystal ball"><br>Crystal ball |  |  |  |  |

Achievements unlock colors and accessories (the codex unlocks the crown, fixing many problems unlocks wings, a streak unlocks the flower and halo).

## Achievements and codex

Right-click → `Codex & records…` shows your streak, the kinds of problems you have learned (the codex), and 28 achievements.

- **Streak**: a day counts if you did **any one** of petting, feeding, playing, washing, confirming a learning card, fixing a problem, or reading a tip (just leaving the app running does not count). Missing a whole day resets the current streak to 0 (your best streak stays).
- **Achievements**: when you meet a condition the pet tells you and gives you **XP** (once per achievement).

| Achievement | Condition | XP reward |
|---|---|---|
| First lesson | You confirmed a learning card for the first time | +5 |
| Studying hard | You confirmed learning cards 10 times | +15 |
| FE sprout | You confirmed learning cards 50 times | +40 |
| Quiz whiz | You answered 5 check quizzes correctly | +10 |
| Quiz master | You answered 25 check quizzes correctly | +30 |
| First fix | You fixed a problem the pet found for the first time | +10 |
| Problem solver | You fixed 10 problems | +30 |
| FE artisan | You fixed 30 problems | +80 |
| Five basics | You learned 5 different problem types | +20 |
| Ten basics | You learned 10 different problem types | +40 |
| Codex complete | You learned every problem type once | +100 |
| Knowledge collector | You read 10 FE tips | +10 |
| Knowledge master | You read every FE tip | +50 |
| Three-day streak | You spent 3 days in a row with your pet | +10 |
| One-week streak | You spent 7 days in a row with your pet | +30 |
| One-month streak | You spent 30 days in a row with your pet | +100 |
| Kind friend | You petted, fed, and played 50 times | +10 |
| Golden-hand keeper | You took care of your pet 200 times | +60 |
| Neat freak | You washed your pet 20 times | +30 |
| Walking buddy | You went on 10 walks | +30 |
| Animal collector | You collected 5 different animals | +40 |
| Gacha regular | You pulled for animals 10 times | +40 |
| Legendary encounter | You met a hidden animal for the first time | +80 |
| First friend | You made your first friend | +10 |
| Friend collector | You have 3 friends | +25 |
| Best buddies | You reached friendship level 3 with a friend | +25 |
| Close friends | You reached friendship level 5 with a friend | +50 |
| Soul mates | You reached friendship level 10 with a friend | +150 |

## Profile card

**Card backgrounds**: the default is Night village (free); City, Christmas and Forest cost 500 coins each (Wardrobe → "Profile card background"). Each background changes what your animal does on the card, and every animal also does its own signature move.

You can put an **animated card** on your GitHub profile where your pet walks around a small town with stairs and a house. Below it are your level (grade color), XP, streak, codex and achievement counts.

![Profile card example](docs/images/profile-card.svg)

**Option 1 — log in and paste the URL (recommended)**: follow [Put your pet on your GitHub profile](#put-your-pet-on-your-github-profile-1-minute) at the top. The server draws the card, so it updates by itself as you level up. The server card also shows your cosmetics (hat, color), name, streak, codex and achievement counts (values reach the server a few seconds after you use the app).

**Option 2 — upload a file (no login)**:

1. Right-click your pet → `Export profile card…` and save `pet-card.svg`.
2. Upload it to the `assets` folder of your profile repository (`<your id>/<your id>`).
3. Add this line to your profile `README.md`:

```html
<a href="https://github.com/junhooo111/dotchi-pet"><img src="./assets/pet-card.svg" width="420" alt="My pet" /></a>
```

The card shows **how your pet looked when you exported it**; export again to overwrite it after a level-up or a new look. In `Customize…` you can choose which of your animals appears on the card, and it shows that animal's own level and look.

## Inspecting your pages (for developers)

The pet looks at `localhost` pages you have open every 10 seconds and finds **50 kinds of basics** that are easy to miss: image alt text, button and link names, input labels, document language, heading order, tap target size, text contrast, horizontal overflow, duplicate ids, blocked zoom, table headers, search description, keyboard focus, color-only links, captions, autoplay sound, image size and lazy loading, render-blocking scripts, mixed content, and more.

The rules are grouped by **who they are for**: screen reader users, keyboard and hand users, vision (low vision, color blindness), hearing, cognition and time, plus search (SEO), responsive, performance, security, and code quality. In `Settings` → `Rules to check` you can turn whole groups on or off (for example, check only for keyboard users).

When it finds something the pet runs next to it and shows a speech bubble: what is wrong, where, and how to fix it. Click the pet to open a **learning card** with why it matters, a fix, a code example, and a short quiz. Confirming the card gives XP (and game money when logged in). It also tells you one of **69 FE tips** every 20 minutes (performance, CSS, JS/TS, React, security, accessibility, network, SEO).

It only looks at `localhost`, `127.0.0.1`, and `*.localhost` pages. Right-click → `Inspection tools` has `Try inspection (open demo page)` and a Chrome extension for your everyday Chrome.

## Right-click menu at a glance

Right-click the pet to open a white-and-gray **pixel-style menu** that appears right away. You can use the mouse or the keyboard (arrow keys, Enter, Esc). Clicking outside closes it.

| Area | What is in it |
|---|---|
| **Header** | Pet name, level rank, and bars for XP, fullness, mood, and cleanliness (the old `Show status`) |
| **5 care buttons** | Pet · Feed · Play · Wash · Walk (**End walk** while walking) |
| Tab **My pet** | Customize… · My pets… · 🎟 Gacha… (ticket count) · Codex & records… · Let it play alone (here only) / Let it roam freely · Export profile card… |
| Tab **Online** | 👥 Friends… · 🏪 Auction house… · 🏆 Rankings… (logged-in players) · ☁ Log in with GitHub / your account (sync, contribution check, copy card URL, log out) |
| Tab **Dev** | Inspect now · Inspection results… · FE tip of the day · Inspection tools (inspection browser, demo page, Chrome extension folder) |
| **Bottom row** | ⚙ Settings · 🔔 News · ⋯ More (check for updates, launch at login, preview moves (test), version) · ⏻ Quit |
| When a new version is ready | An **Install version … and restart** line appears under the header |

The tray icon menu has the same content (tabs appear as submenus).

## Settings and updates

Right-click → **`Settings…`**. Changes apply and save immediately.

| Item | Choices | Description |
|---|---|---|
| Pet size | 1x (default) / 2x / 3x | 1x is about the size of a mouse cursor |
| Page inspection | On / Off | Off means the pet only plays |
| Inspection interval | 5, 10 (default), 30, 60 s | How often open local pages are checked |
| **Language** | Auto (default) / 한국어 / English | Auto follows your PC: Korean if your language is Korean or your region is Korea, otherwise English. Menus, bubbles, windows, inspection cards, and FE tips change |
| FE tip notifications | Off / 10 / 20 (default) / 60 min | How often a tip bubble appears when the pet is idle |
| Rules to check | Per rule or per group | Rules turned off are not reported |
| Auto update | On (default) / Off | Tells you and downloads new versions |
| News | On (default) / Off | The pet tells you about new news |

New versions are downloaded in the background and installed when you quit the pet (or right-click → `Install and restart`).

## Privacy and safety

- **Without logging in, almost nothing leaves your PC.** There are no analytics or ads, and inspected content is never sent out. (It only reads public files in this repository to check for new versions and news.) The one exception is **anonymous error reports**, only if you turn them on in Settings.
- **Anonymous error reports (optional, off by default)**: with `Settings → Send anonymous error reports` on, the app sends only the **type and count** of problems (for example a crash or a failed server call), the app version and the OS type (win32/darwin). No name, account, path, error text or screen contents are sent, and no login info is attached, so even the server cannot tell who sent it. Details: [docs/error-reporting.md](docs/error-reporting.md).
- **If you log in (optional)**, your GitHub name and avatar URL (for display) and your progress (animals, XP, tickets, cosmetics, codex file) are stored on your account on the server (Supabase). Your email is not stored. No password is used (GitHub login), and the login info is encrypted in this PC's secure storage. Rankings, the profile card, and the auction house show only your GitHub name, pet and its look, and scores, and you can turn them off at any time. Friends see only your GitHub name and avatar, your featured pet (species and level), days together, and friendship. Inspected page content is never sent to the server, even when logged in.
- Page inspection looks only at `localhost`, `127.0.0.1`, and `*.localhost` tabs.
- The Chrome extension has minimal permissions (no cookies or history). It only sends a "problem list" to the pet app on this PC, never page content or input values.

## FAQ

**My friend request does not go through.** They must have logged in to the app with GitHub at least once. A leading `@` in the username is fine.

**The roulette takes too long.** Turn off Windows `Settings ▸ Accessibility ▸ Visual effects ▸ Animation effects` and it finishes almost at once.

**The pet does not appear.** Check the tray icon (press `^` to expand). If it is not running, launch `Dotchi Pet` from the Start menu.

**Clicks do not work.** Click the pet itself; the transparent area around it passes clicks through on purpose.

**The installer is blocked.** Click `More info` → `Run anyway` (see Install above). Some antivirus programs may also be suspicious of an unsigned app; add an exception or build from source ([developer docs](docs/development.md)).

**Will the pet get in the way of my work?** The transparent area around the pet passes clicks through, and apart from hanging from the mouse after it sits still for about 10 seconds, it does not touch your mouse. You can change its size in Settings.

**Does it use a lot of CPU?** It only draws pixel art on a small canvas.

**Can I leave my tickets unused?** Yes, they never expire.

**Does my pet die if I leave it alone?** No. It only gets hungry and dirty, and recovers when you care for it.

**Can I rename my pet?** Yes, any time in Customize.

**Does it depend on a framework (React, Vue…)?** Page inspection reads the rendered result (the DOM), so it works with any framework. Deployed real sites are deliberately not inspected, for safety.

**I want to start over.** Quit the app and delete the `%APPDATA%\desktop-tamagotchi` folder.

## More

- [Inspection guide](docs/inspection-guide.md) (in Korean)
- [Developer docs](docs/development.md) (in Korean)
- [Releases](https://github.com/junhooo111/dotchi-pet/releases)
