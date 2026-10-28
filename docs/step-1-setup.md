# Step 1: What you need and how to connect the glasses

Goal of this step: on your laptop you can **see what the glasses see** and
**hear the laptop talk in the glasses**. No AI yet. Test it at home, not at the track.

## How the signal flows

```
Glasses camera ──Bluetooth/Wi-Fi──> Phone (WhatsApp, account A)
                                        │  video call over the internet
                                        ▼
                               Laptop (WhatsApp Desktop, account B)
                                 │ screen capture ~5 fps  → AI pipeline
                                 │ OBS records the call   → post-session video
                                 ▼
          AI voice ──> virtual mic ──> call audio ──> glasses speakers
```

## 1. Shopping and accounts list

### Hardware
| Item | Why | Notes |
|---|---|---|
| Ray-Ban Meta glasses | camera + open-ear speakers | Check they fit under your helmet. Many track days require one. |
| Phone (iPhone or Android) | runs the glasses and the call | Mount it in the car. Never touch it while driving. |
| Laptop (Windows or Mac) | runs everything else | Can sit in the car or in the pits. The call goes over the internet either way. |
| Good mobile data at the track | the call needs it | Coverage at tracks is often weak. Check it before you go. |
| Glasses charging case + power bank | video calls drain the glasses fast | Time how long yours last on a call at home. |

### Accounts
| Account | Why |
|---|---|
| Meta account + **Meta AI app** on the phone | pairs and controls the glasses |
| **WhatsApp account A** on the phone, linked to the glasses | makes the call from the glasses |
| **WhatsApp account B** (a *different* phone number) | receives the call on the laptop. You can't call yourself, so you need two accounts. A second SIM/eSIM or a cheap prepaid number works. |
| **Anthropic API account** (console.anthropic.com) with billing and an API key | for the corner reading in step 3. Not needed for this step. |

### Software on the laptop (we'll install it together, one at a time)
| Software | Why | Free? |
|---|---|---|
| WhatsApp Desktop | answers the call and shows the POV video | yes |
| Virtual audio cable: **VB-Audio Virtual Cable** (Windows) or **BlackHole 2ch** (Mac) | gets the laptop's voice into the call | yes |
| **OBS Studio** | records the POV video for the post-session render | yes |
| Python 3.11+ | runs the coach code | yes |
| ffmpeg | video processing for the final render | yes |

## 2. Connection test (do this at home)

1. **Pair the glasses.** Open the Meta AI app, pair the glasses, update firmware.
2. **Link WhatsApp to the glasses.** In the Meta AI app, go to the glasses' settings
   → connected apps / communications → WhatsApp → connect (account A).
3. **Set up the laptop.** Install WhatsApp Desktop and log in with account B.
4. **Start the call.** From the phone (account A), video-call account B.
5. **Switch to the glasses camera.** During the call, double-press the capture button
   on the glasses (or say "Hey Meta, switch to my glasses camera").
6. **Answer on the laptop.** You should now see your own point of view on the laptop. ✅ Video works.
7. **Send audio back.**
   - In WhatsApp Desktop settings, set **Microphone** to the virtual cable
     (`CABLE Output` on Windows, `BlackHole 2ch` on Mac).
   - Set WhatsApp's **speaker** output to headphones or mute it, so the car noise
     from the glasses doesn't loop back.
   - Play any sound into the virtual cable (we'll give you a test script). You should
     hear it in the glasses. ✅ Audio works.
8. **Measure the delay.** Look at a stopwatch on your phone/screen through the glasses
   and compare it with what the laptop shows. Write the number down. It matters a lot
   in step 3.

## 3. Things to know now (they shape the design)

- **Delay.** The video call probably adds about 0.3–1 s of delay. At 150 km/h you
  cover about 42 m every second. So the AI **cannot** react to what it sees for a
  "brake now" cue. The plan: learn the track map and braking points over the first
  laps, then time cues from **where you are on the map** (GPS + vision). Claude plans
  ahead and refines between corners. It doesn't decide in the moment.
- **Video quality.** The call stream is compressed and lower resolution than the
  glasses' own recordings. That's fine for finding road edges and corners. The
  post-session video will look like a video call, not like 4K.
- **Lap timing and the mini-map will need GPS.** The phone's GPS is a start. A
  dedicated 10–25 Hz GPS logger is much better. Don't buy one yet; we'll decide in step 5.
- **Upgrade path.** Meta's *Wearables Device Access Toolkit* (developer SDK) lets an
  app on the phone get the glasses' camera and audio directly, without the call trick.
  That would cut delay and improve quality. Check whether your glasses and region are
  supported before relying on it. The video call works today, so we start with that.
- **Safety by design.** If the call drops, freezes or the image goes dark, the coach
  goes silent. It never fills gaps with guesses.
