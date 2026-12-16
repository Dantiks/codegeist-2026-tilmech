# Demo video: shot list and voiceover (target 2:45, hard limit 3:00)

Before recording: deploy the app, install it on the dev site, and create a JSM project ("Customer Support", key `HELP`, already created with the 3 tickets HELP-1..3). Create the three sample tickets below through the customer portal or as issues **after** the app is installed, so the auto-triage trigger runs on them. Record at 1080p and zoom the browser to about 125%.

| # | Time | Screen | Voiceover |
|---|---|---|---|
| 1 | 0:00-0:15 | Title card "Tilmech: ticket interpreter for Central Asia", then the JSM queue with three tickets in different languages | "Support teams in Central Asia get tickets in Kyrgyz, Russian, Uzbek, Kazakh and Tajik, often mixed in one message. Agents can't read everything, and urgent cases wait. I'm Daniel from Bishkek, and this is Tilmech." |
| 2 | 0:15-0:30 | Queue: zoom on labels `tilmech-lang-ky`, `tilmech-lang-uz`, `tilmech-fraud-risk`, `tilmech-urgency-critical` | "Every new ticket is triaged automatically by a Forge trigger. Tilmech adds language, urgency and risk labels, so queues and automation can route by language." |
| 3 | 0:30-1:05 | Open the Kyrgyz ticket, then the Tilmech panel: badges, English summary, then "Show full translation" | "This one is in Kyrgyz. Tilmech detects the language and writes an English summary and a full translation: money left the card but never arrived. Category: payment failure, urgency with a reason." |
| 4 | 1:05-1:30 | Scroll to the suggested reply in Kyrgyz and its EN back-translation; edit one word; click "Send reply to customer"; show the comment | "It drafts a polite reply in Kyrgyz, in the customer's own language, with an English back-translation so the agent knows exactly what is being sent. The agent edits it and sends. Nothing is sent without a human click." |
| 5 | 1:30-2:00 | Open the Russian fraud ticket: red "fraud risk" and "personal data" badges, critical urgency, the internal note already present; zoom on `[CARD ****1111]` | "This Russian ticket is a classic scam: a fake security-service call asking for an SMS code. Tilmech flags fraud risk and critical urgency. It already left an internal note, and the card number was masked before anything reached the AI." |
| 6 | 2:00-2:30 | Uzbek ticket: open Rovo chat, pick "Tilmech Ticket Interpreter", type: "What does this customer want? Draft a shorter reply in Uzbek." Then: "Add a triage note." | "Agents can also ask the Rovo agent. It calls the same Forge actions: summary, Uzbek reply in Latin script, back-translation. And it adds an internal note when asked." |
| 7 | 2:30-2:45 | Architecture slide: detect, mask, Forge LLM, validate, merge, labels/property; then the GitHub URL | "Under the hood: offline language and fraud heuristics, PII masking, Forge LLMs with no external API keys, strict JSON validation, and a rule that heuristics can only raise risk. It's open source on GitHub. Thanks for watching." |

Tips: cut waiting time while the LLM runs. Keep the mouse still. If Forge LLMs are not available on your site, show the "heuristics only" mode honestly and say so in the voiceover.

---

## Sample tickets (SYNTHETIC, written for this demo, not real customer data)

The same texts are in `test/fixtures.js`. The card number is the public Visa test number.

### 1. Kyrgyz: payment did not arrive
**Summary:** Акча досума келген жок

> Саламатсызбы! Кечээ кечинде сиздердин тиркемеңиздер аркылуу досума 5000 сом которгом. Акча менин картамдан чечилип калды, бирок досума келген жок. Колдоо кызматына эки жолу чалдым, эч ким жооп берген жок. Сураныч, тезирээк текшерип бериңиздерчи, бул акча мага абдан керек.

*Gloss:* Hello! Yesterday evening I transferred 5000 som to a friend through your app. The money was taken from my card but did not reach my friend. I called support twice and nobody answered. Please check it as soon as possible, I really need this money.

### 2. Russian: SMS-code fraud
**Summary:** Списали деньги после звонка "службы безопасности"

> Здравствуйте! Мне сегодня позвонил человек, представился сотрудником вашей службы безопасности и попросил назвать код из СМС. Я назвала код, и через пять минут с моей карты списали 12 000 сомов. Номер карты 4111 1111 1111 1111. Срочно заблокируйте карту и верните деньги!

*Gloss:* Hello! Today a man called me, said he was from your security service and asked for the code from an SMS. I told him the code, and five minutes later 12,000 som was taken from my card. Card number 4111 1111 1111 1111. Block the card urgently and return the money!

### 3. Uzbek (Latin): order not delivered
**Summary:** Buyurtma yetib kelmadi

> Assalomu alaykum. Ikki haftadan beri buyurtmam yetib kelmadi, kuryer telefonni ko'tarmayapti. Buyurtma raqami 58231. Iltimos, buyurtmam qayerda ekanini tekshirib bering. Agar bu hafta yetkazilmasa, pulimni qaytarishingizni so'rayman.

*Gloss:* Hello. My order has not arrived for two weeks, and the courier does not answer the phone. Order number 58231. Please check where my order is. If it is not delivered this week, I ask you to return my money.

### Optional 4. Mixed Kyrgyz and Russian, abusive
> Салам! Үч күндөн бери үйдө интернет жок, а вы вообще работаете или нет? Ар бир чалганда оператор «күтө туруңуз» дейт. Операторлоруңар келесоо го!

*Gloss:* Hi! There has been no internet at home for three days. Do you even work or not? Every time I call, the operator says "please wait". Your operators must be idiots!
