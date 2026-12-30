# Changelog

## 1.16.2
- A score said straight after a new game or turn starts is no longer missed.

## 1.16.1
- Short scores such as "six" and "five" are heard better. The app now uses words the phone only half heard, knows what short numbers are often mistaken for ("sicks", "fife"), and leaves much shorter gaps between listening. "Score six" still works best.

## 1.16.0
- Fixed: hands-free scoring could stop hearing you until a score was typed in. The app now notices when the phone's listening has stalled and restarts it, and the button says "Wait" when it isn't listening. If the internet is the problem, it says so and keeps trying.
- Darts at a double, hands-free. The app asks aloud and waits for you to say a number, for checkouts too. If it hears nothing for 10 seconds, it asks once more. Or say it with the score: "sixty, two darts at a double". Each has its own switch under Saying scores in the game setup, and both start switched on.
- Short words it didn't understand are shown on the screen, so you can see what it heard.

## 1.15.0
- Themes. In Settings, choose Classic (light or dark), Pub (dark wood and brass), Stage (near-black with bright yellow) or High contrast (black on white). Each device keeps its own theme.

## 1.14.0
- A tidier app. While you play, the scores and buttons fill the screen and there is nothing to scroll. Repeated or unneeded words are gone.
- A new first page for the menu. One tap on Play starts your last game again with the same players, and every other game is listed below it. Players and stats, Tournament and Settings are now pages of their own. If you are in the middle of a game, New game asks you to tap twice.
- If the last game is finished, the app opens on this page.
- Fixed: "Tap it on the board" did nothing when you added a dart by hand.
- Fixed: messages didn't show while you were in the menu, and the camera picture could be cut off after starting a game.
- Fixed: game history stopped at 60 games. It now shows them all.
- The Back button on your phone goes back a page in the menu instead of leaving the app, and reloading keeps you where you were.
- The end-of-game stats no longer list the 1-dart average. It is always a third of the 3-dart average.

## 1.13.0
- Play with someone elsewhere. In Game setup, tap "Invite someone to play from elsewhere" and send them the link. They open it in their browser, type their name, and score at their own board while you all see the same scoreboard. Works for up to 7 guests, in every game.
- Guests don't need your family PIN, and the link opens that one game only: not your players, photos, stats or other games. It stops working when you end the invite, or a day after you last used it.
- Everyone scores their own turns. If a connection drops, throws are kept and sent when it is back, and you can score for someone who is offline.
- With camera scoring, tap a dart to see its picture, whichever board it was thrown at.
- If a guest's name matches one of your saved players, the game counts for their stats.
- Your device keeps the score, so keep the app open while you play.

## 1.12.0
- Trophies. 22 to win, from a first win to a nine-darter. New ones show when the game ends, and each player's page (Menu, then Players and stats) shows all of them with the date they were won, and their best average in one game. Games you have already played count.
- Play against your own recent form. Once a saved player has 3 games of X01, pick their name under Computer opponent in Game setup. The computer then plays at the average of their last 10 games. Their page keeps the score.
- Three new party games. Gotcha: count up to exactly 301, and land on someone's score to send them back to 0. Bermuda: 13 targets, and a blank turn halves your total. Hammer Cricket: later darts count for more, and a blank turn costs you. All three work with teams, tournaments and the computer.

## 1.11.0
- Say your scores. In Game setup, set "Say your scores" to "Tap the microphone" or "Hands-free", then use the microphone button on the game screen. Say the total ("one hundred and forty"), or the darts ("treble 20, 5, 1"). "Next", "undo" and "no score" work too. In X01 and Count Up you can say totals; other games need each dart.
- It stops listening while the caller speaks, so it doesn't score what the caller says. It is off until you choose it, and never listens until you tap the button.
- Your browser does the listening. Chrome may send what it hears to Google to turn it into words, so it usually needs the internet.

## 1.10.1
- Fixed: on small phones with 3 or more players, the avatar could cover part of a player's name line.

## 1.10.0
- Player photos. Open Menu, then Players and stats, tap a player, and take or choose a photo under Manage. It is cut to a small square on your phone before it is sent. Removing the player removes the photo.
- Family PIN. Set "pin" in the app's Configuration tab in Home Assistant (6 digits or more), then restart the app. Each phone or tablet asks for it once. Without it, nobody can see players, photos, scores or dart pictures, or join your room. Leave it empty for no PIN. Changing it signs every device out.

## 1.9.0
- Avatars. Open Menu, then Players and stats, tap a player and pick one under Manage. It shows on the scoreboard, in the player lists and on all your devices. Players without one show their initial, and the computer gets a robot. In teams, the card shows whoever is throwing.

## 1.8.0
- New choice in Game setup: "When you enter scores by hand". Pick "Type one 3-dart total, then move on by itself" to get a number pad on the game screen. Type the total, tap OK, and the next player's turn starts. Undo takes you back to change it. Works in X01 and Count Up, and each device remembers its own choice.
- With that on, it only asks about darts at a double when one could really have been thrown, and one tap answers it. Checkouts still ask how many darts you used.
- Fixed: the caller said a typed score twice.
- Fixed: undoing the winning turn and changing the score now corrects the saved game too.

## 1.7.0
- Teams: tick Teams in Game setup to play 2 against 2 (or 3 v 3, 4 v 4). Each side shares one score and its players take turns. The name underlined is the one to throw. Works in X01, Cricket, Around the Clock, Shanghai, Halve-It and Count Up. Everyone still gets their own stats.
- Tournaments: Game setup, then Tournament. A knockout, or everyone plays everyone, for 3 to 16 players, with a random draw and a final table. Tap Save the result after each match. The last result can be undone.

## 1.6.0
- A picture of each dart. Tap a dart's score to see the camera's picture of where it landed, on the scoreboard too. For earlier turns, open Menu, then Scorecard, and tap an underlined dart.
- "Save picture" in the scorecard keeps a copy on your device.
- The darts server keeps the last 300 pictures, for up to 2 days (about 15 MB). They only show the board.
- Fixed: if the darts were pulled out while you were correcting one, the correction could land on the next player.

## 1.5.0
- Camera scoring works much better with the phone facing the board. It no longer mistakes the flights or a shadow for the point.
- "check" now also marks darts that landed right next to a wire, or that could be read two ways. Tap the dart to change its score.
- Very bright lights no longer confuse it. It copes with short, long, slim and wide darts.

## 1.4.0
- Fixed: the camera picture on the game screen was black before lining up, and frozen afterwards. It is now live.
- Camera scoring rebuilt. It now works out where each dart's point went in, allowing for the phone's angle and for shadows. Darts it is unsure about are marked "check".
- Lining up now fits the whole board, at any angle. If the phone gets knocked, it lines itself up again.
- Pulling the darts out starts the next player's turn, even if fewer than three were scored. A dart that falls out by itself does not.
- For the best scores, put the phone well to one side of the board (or above or below), not straight in front.
- The camera restarts after switching apps while lining up, or if the picture freezes. The screen stays on during a game.
- Two phones: darts thrown while the wifi drops are kept and sent when it is back, and nothing counts twice.
- A double tap on Next, or both phones tapping it together, no longer skips a player.
- Put the app on your home screen from the bottom of the Menu. It opens and scores without the server, and sends the games later.
- Players and stats: head-to-head records.

## 1.3.0
- New, simpler line-up (calibration). The camera stays live, so you can move the phone until the board is in the picture (a yellow outline shows when it sees the board). Then tap the middle of the board. Check the outline and tap Save, or Try again.
- Only if it can't find the edges does it ask for 4 taps.
- Camera on/off button on the line-up screen. The Camera menu now has: Line up the board, Board is empty, Reset line-up, Take photo, Stop camera.

## 1.2.8
- Calibrate now turns the camera on by itself, and waits for a real picture before you line up the board.
- The camera turns itself back on when you come back to the page (phones stop it when you switch apps or the screen goes off).
- Clear messages when the camera can't start: permission blocked (and how to allow it), camera in use by another app, or no picture.

## 1.2.7
- Settings: choose a Male or Female caller voice. It picks a UK English voice of that kind when the phone has one; otherwise it makes the default voice deeper or higher and says so.

## 1.2.6
- X01 can now start from 101 or 201 as well.

## 1.2.5
- Find board is much more reliable: it looks for the outer red/green ring with the treble ring inside it, checks the size, and never guesses when no board is in view.
- Calibration shows "No dartboard found" when it can't see a board, plus a small picture of where the 4 points go and a tip to turn the phone sideways.

## 1.2.4
- The two-phone pairing panel and the phone pill only show when you choose a two-phone option.
- Camera settings and camera help are hidden with No camera and on the scoreboard.

## 1.2.3
- No-camera play fits on one screen with no scrolling (phones in portrait, tablets in landscape): compact scores, keypad always in reach.
- The board is hidden in no-camera play; it only appears if you choose to tap a dart on it when fixing a dart.

## 1.2.2
- Game setup starts with "This phone or tablet is": one phone with camera, no camera, or two phones (scoreboard or camera). It replaces the separate camera tickbox, which was hidden on a phone set up as a scoreboard.

## 1.2.1
- The menu shows the version number.
- If the app is updated while a phone has the page open, a yellow bar offers to reload it.
- Browsers and Cloudflare are told never to keep an old copy of the page.

## 1.2.0
- Moving to this app (or after a server reset), phones send the players and stats they have saved, so nothing is lost.

## 1.1.0
- First version from GitHub: camera scoring, two-phone mode, all game modes, stats, scorecard fixes, full-screen calibration, server hardening and tests.
