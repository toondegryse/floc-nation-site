# Thai text for a native-speaker check

Every Thai string on the site, next to its English one. Toon's native-speaker contact checks this list before Thai becomes the default at go-live (gate G3). Nothing here is final until that check is done.

**How to check:** read the Thai column. Change any Thai that sounds unnatural, too formal or wrong for Bangkok homebrewers. Write the fix next to it (a comment on the Trello card is fine). The builder copies the changes into the site.

**Where it lives:** the page text is in `docs/th/index.html`, `docs/th/tools.html`, `docs/th/calculator.html`, `docs/th/abv.html`, `docs/th/keg.html`, `docs/th/refractometer.html`, `docs/th/units.html` and `docs/th/brew-day.html`. The text the calculators write while you type is in `docs/js/i18n.js`. The beer style guides are in `docs/js/styles.js`. Change both the file and this list.

**Choices worth a second look:**
- *Volumes* (the unit for CO2) is written วอลุ่ม. Decided: Toon keeps วอลุ่ม rather than the English word (Sat 21 Nov).
- *Batch* is แบตช์ and *priming* is ไพรมิ่ง, as Thai homebrewers usually say them. OK?
- The tagline is translated: ต้มเบียร์และสร้างเครื่องมือเองในกรุงเทพฯ. Or should the Thai pages keep the English "Brewed and built in Bangkok" as a brand line?
- Home page copy (T16): the three venture names are Thai words, ระบบอัตโนมัติ, เมอร์ช and วันต้มเบียร์, not the English Automation, Merch and Brew days. All three are placeholders for now. Is เมอร์ช clear to Thai homebrewers, or is เสื้อ (shirt) better while the merch is only a T-shirt?
- Home page copy (T16): loanwords and new terms. *Dextrose dispenser* is เครื่องจ่ายเดกซ์โทรส. *Flocculation* stays in English letters, so readers see where "Floc" comes from (or ฟล็อกคูเลชัน?). แชร์ is used for "share". OK?
- Home page copy (T16): the tone is relaxed and spoken, as in แก้ยังไง, โผล่ and แวะมาดู. Right for the brand, or a little more formal (แก้อย่างไร)?
- Home page copy (T16): the T-shirt "isn't available yet" is ตอนนี้ยังไม่พร้อม, to avoid words about selling or ordering. Does it read naturally?
- Home page copy (T16), points from the review: the hero ต้มเบียร์เองในกรุงเทพฯ กับเครื่องมือที่ช่วยให้ต้มง่ายขึ้น: does กับ read as "brewing *with* tools" rather than "brewing, *and* the tools"? The Automation line (เครื่องมือที่ทำแทนเรา… and the เพราะ… sentence about the dispenser) may follow the English word order too closely. Brew days: และได้ลองวิธีแก้ has no subject. Spoken words (ยังไง, โผล่) sit next to written ones (จึง, เท่าไร): is the mix OK? เมอร์ช or เมิร์ช?
- Words in {curly brackets} are filled in by the page (a number, a style name or a sugar name). Keep them as they are.
- Error messages are listed by the field and problem they cover, e.g. (tempC.out-of-range).
- Screen-reader line (T22): {batch} กรัมสำหรับทั้งแบตช์ {perBottle} กรัมต่อขวด is not shown on the page. A screen reader reads it out a moment after the brewer stops typing, e.g. "123.1 กรัมสำหรับทั้งแบตช์ 2.03 กรัมต่อขวด". Does it sound natural read aloud? The error messages and notes are read out the same way, word for word.
- Upper limits (T21): "must be 10000 litres or less" is written ต้องไม่เกิน {max} ลิตร ("must not be more than"). The page fills in the figure without a comma, e.g. 10000, because the field doesn't take "10,000" (T22). OK?

## Home page (`docs/th/index.html`)

| English | ไทย (Thai) |
|---|---|
| Skip to content | ข้ามไปยังเนื้อหา |
| Floc Nation, home | Floc Nation หน้าแรก |
| Main | เมนูหลัก |
| Brewed and built in Bangkok | ต้มเบียร์และสร้างเครื่องมือเองในกรุงเทพฯ |
| Floc Nation · Brewed and built in Bangkok | Floc Nation · ต้มเบียร์และสร้างเครื่องมือเองในกรุงเทพฯ |
| Floc Nation brews beer at home in Bangkok and builds its own tools along the way. | Floc Nation ต้มเบียร์ที่บ้านในกรุงเทพฯ และสร้างเครื่องมือเองไปด้วย |
| Home | หน้าแรก |

The header changed in T28 and again in T31. It now reads หน้าแรก · เครื่องมือ · English on every page: see "Added Mon 30 Nov (T31)" below.

## Home page copy (T16, draft)

The approved home page text from `COPY.md`, with a Thai draft. It is on the preview's Thai home page (`docs/th/index.html`) since Sat 28 Nov, as a draft, until this check is done. Each row is one piece of text on the page: a heading, a bold name, a paragraph or the link. Bold is left out here, so the table shows the words only.

| English | ไทย (Thai) |
|---|---|
| Home brewing in Bangkok, and the tools that make it easier. | ต้มเบียร์เองในกรุงเทพฯ กับเครื่องมือที่ช่วยให้ต้มง่ายขึ้น |
| About Floc Nation | เกี่ยวกับ Floc Nation |
| Floc Nation brews beer at home in Bangkok and builds its own tools along the way. We share what goes wrong, why, and how it gets fixed. The name comes from flocculation: yeast clumping together and dropping out, so the beer clears. | Floc Nation ต้มเบียร์ที่บ้านในกรุงเทพฯ และสร้างเครื่องมือเองไปด้วย เราแชร์ปัญหาที่เจอ ว่าเกิดจากอะไร และแก้ยังไง ชื่อนี้มาจากคำว่า flocculation คือการที่ยีสต์จับตัวกันเป็นก้อนแล้วตกตะกอนลงก้นถัง เบียร์จึงใส |
| What we work on | สิ่งที่เราทำอยู่ |
| Automation | ระบบอัตโนมัติ |
| Tools that take the slow, error-prone steps out of brewing. One is a dextrose dispenser, because measuring priming sugar by hand is fiddly. We're still building it. | เครื่องมือที่ทำแทนเราในขั้นตอนที่ช้าและพลาดง่ายตอนต้มเบียร์ หนึ่งในนั้นคือเครื่องจ่ายเดกซ์โทรส เพราะการตวงน้ำตาลไพรมิ่งด้วยมือเป็นงานจุกจิก ตัวนี้เรายังสร้างไม่เสร็จ |
| Merch | เมอร์ช |
| A Floc Nation T-shirt for people who brew. It isn't available yet. | เสื้อยืด Floc Nation สำหรับคนต้มเบียร์ ตอนนี้ยังไม่พร้อม |
| Brew days | วันต้มเบียร์ |
| A batch brewed from start to finish. This is where problems show up and fixes get tested. We share brew days online. They aren't open to visitors. | ต้มเบียร์หนึ่งแบตช์ตั้งแต่ต้นจนจบ เป็นวันที่ปัญหาโผล่ออกมา และได้ลองวิธีแก้ เราแชร์วันต้มเบียร์ทางออนไลน์ แต่ไม่ได้เปิดให้คนแวะมาดู |
| Priming-sugar calculator | คำนวณน้ำตาลไพรมิ่ง |
| Bottling soon? The priming-sugar calculator tells you how much sugar to add, for the whole batch and per bottle. | ถ้าใกล้จะบรรจุขวดแล้ว เครื่องคำนวณน้ำตาลไพรมิ่งจะบอกว่าต้องใส่น้ำตาลเท่าไร ทั้งแบตช์และต่อขวด |
| Open the calculator | เปิดเครื่องคำนวณ |
| Fermentation finished? The ABV calculator works out how strong your beer is from the starting and final gravity. | ถ้าหมักเสร็จแล้ว เครื่องคำนวณ ABV จะบอกว่าเบียร์ของคุณแรงแค่ไหน จากค่า OG และ FG |
| Kegging, or using a refractometer? The Tools page has those calculators, and all the others. | ถ้าจะใส่ถังเคก หรือวัดด้วยรีแฟรกโตมิเตอร์ หน้าเครื่องมือ มีเครื่องคำนวณสำหรับงานนั้น และเครื่องมืออื่นๆ ทั้งหมด |
| Questions and fixes | คำถามและวิธีแก้ |
| Brewing at home, in Bangkok or anywhere else? Bring your questions and your fixes to any of the accounts below. | ถ้าคุณก็ต้มเบียร์เอง ไม่ว่าจะในกรุงเทพฯ หรือที่ไหนก็ตาม มาถามหรือแชร์วิธีแก้ของคุณได้ทุกช่องทางด้านล่าง |
| Follow along | ติดตามเรา |
| Floc Nation is flocnationbrew on: | Floc Nation ใช้ชื่อ flocnationbrew ในทุกช่องทาง |

## Calculator page (`docs/th/calculator.html`)

| English | ไทย (Thai) |
|---|---|
| Skip to content | ข้ามไปยังเนื้อหา |
| Floc Nation, home | Floc Nation หน้าแรก |
| Main | เมนูหลัก |
| Brewed and built in Bangkok | ต้มเบียร์และสร้างเครื่องมือเองในกรุงเทพฯ |
| Find us as flocnationbrew on | ติดตามเราในชื่อ flocnationbrew ได้ที่ |
| Priming-sugar calculator · Floc Nation | คำนวณน้ำตาลไพรมิ่ง · Floc Nation |
| Work out how much priming sugar to add at bottling, for the whole batch and for each bottle. | คำนวณว่าต้องใส่น้ำตาลไพรมิ่งเท่าไรตอนบรรจุขวด ทั้งสำหรับทั้งแบตช์และต่อขวด |
| Home | หน้าแรก |
| Priming-sugar calculator | คำนวณน้ำตาลไพรมิ่ง |
| How much sugar to add at bottling, for the whole batch and for each bottle. | ต้องใส่น้ำตาลเท่าไรตอนบรรจุขวด ทั้งแบตช์และต่อขวด |
| Too little sugar gives flat beer. Too much gives gushers, or bottles that burst. The right amount depends on how much beer you have, how fizzy you want it and how warm it got after fermentation. | น้ำตาลน้อยไป เบียร์จะไม่ซ่า มากไป เบียร์จะพุ่งล้นตอนเปิด หรือขวดอาจระเบิด ปริมาณที่พอดีขึ้นอยู่กับว่ามีเบียร์เท่าไร อยากให้ซ่าแค่ไหน และหลังหมักเสร็จเบียร์เคยอุ่นขึ้นถึงกี่องศา |
| The calculator needs JavaScript. Turn it on to see the results. | เครื่องคำนวณนี้ต้องใช้ JavaScript เปิดใช้งานก่อนเพื่อดูผลลัพธ์ |
| Your beer | เบียร์ของคุณ |
| Beer volume in litres | ปริมาณเบียร์ เป็นลิตร |
| How much beer you are bottling. | ปริมาณเบียร์ที่จะบรรจุขวด |
| litres | ลิตร |
| Bottle size | ขนาดขวด |
| Custom bottle size in ml | ขนาดขวดที่กำหนดเอง เป็นมิลลิลิตร |
| ml | มล. |
| Beer style | สไตล์เบียร์ |
| Picking a style fills in its usual CO2 target. You can still change the target. | เลือกสไตล์แล้วจะได้ค่า CO2 เป้าหมายที่นิยมของสไตล์นั้น ยังแก้ค่าเป้าหมายเองได้ |
| Target CO2 in volumes | CO2 เป้าหมาย เป็นวอลุ่ม |
| Type the CO2 level you want, in volumes. | พิมพ์ระดับ CO2 ที่ต้องการ เป็นวอลุ่ม |
| volumes | วอลุ่ม |
| Highest temperature after fermentation in °C | อุณหภูมิสูงสุดหลังหมักเสร็จ เป็น °C |
| The warmest the beer has been since fermentation finished. It sets how much CO2 is still in the beer. | อุณหภูมิที่เบียร์อุ่นที่สุดตั้งแต่หมักเสร็จ ค่านี้บอกว่าในเบียร์ยังเหลือ CO2 อยู่เท่าไร |
| Sugar | น้ำตาล |
| Dextrose (corn sugar) | เดกซ์โทรส (น้ำตาลข้าวโพด) |
| Table sugar | น้ำตาลทราย |
| Sugar to add | น้ำตาลที่ต้องใส่ |
| Dextrose for the whole batch | เดกซ์โทรสสำหรับทั้งแบตช์ |
| Dextrose per 330 ml bottle | เดกซ์โทรสต่อขวด 330 มล. |
| Mixing the sugar into the whole batch before bottling? Use the batch figure. Adding it to each bottle? Use the per-bottle figure. | ถ้าผสมน้ำตาลลงในเบียร์ทั้งแบตช์ก่อนบรรจุ ให้ใช้ตัวเลขทั้งแบตช์ ถ้าใส่ทีละขวด ให้ใช้ตัวเลขต่อขวด |
| Beer keeps some CO2 after fermentation, and less of it the warmer it got. The calculator works out what is left, then the sugar needed to reach your target. | หลังหมักเสร็จ เบียร์ยังมี CO2 เหลืออยู่บ้าง ยิ่งเบียร์เคยอุ่นมากก็ยิ่งเหลือน้อย เครื่องคำนวณจะหาว่าเหลือเท่าไร แล้วคิดน้ำตาลที่ต้องใส่ให้ถึงเป้าหมาย |
| g (grams) | กรัม |

## Text the calculator writes while you type (`docs/js/i18n.js`)

| English | ไทย (Thai) |
|---|---|
| Use bottles rated for high pressure. | ใช้ขวดที่ทนแรงดันสูง |
| No sugar needed: the beer already holds this much CO2. | ไม่ต้องใส่น้ำตาล เบียร์มี CO2 ถึงระดับนี้อยู่แล้ว |
| Dextrose | เดกซ์โทรส |
| Table sugar | น้ำตาลทราย |
| Sugar | น้ำตาล |
| beer volume | ปริมาณเบียร์ |
| bottle size | ขนาดขวด |
| target CO2 | CO2 เป้าหมาย |
| highest temperature | อุณหภูมิสูงสุด |
| Fill in the {fields} to see how much sugar to add. | กรอก{fields} เพื่อดูว่าต้องใส่น้ำตาลเท่าไร |
| Fix the marked fields to see the result. | แก้ช่องที่ทำเครื่องหมายไว้ เพื่อดูผลลัพธ์ |
| The calculator can't work with these numbers. Check each field. | เครื่องคำนวณใช้ตัวเลขชุดนี้ไม่ได้ ลองตรวจดูแต่ละช่องอีกครั้ง |
| ,  |   |
|  and  |  และ |
| {sugar} for the whole batch | {sugar}สำหรับทั้งแบตช์ |
| {sugar} per {ml} ml bottle | {sugar}ต่อขวด {ml} มล. |
| The beer already holds about {vols} volumes of CO2. | เบียร์มี CO2 อยู่แล้วประมาณ {vols} วอลุ่ม |
| {batch} grams for the whole batch, {perBottle} grams per bottle. | {batch} กรัมสำหรับทั้งแบตช์ {perBottle} กรัมต่อขวด |
| Type the CO2 level you want, in volumes. | พิมพ์ระดับ CO2 ที่ต้องการ เป็นวอลุ่ม |
| {style}: usually {range}. | {style}: ปกติ {range} |
| Your target is outside this range. | ค่าเป้าหมายของคุณอยู่นอกช่วงนี้ |
| {min} to {max} volumes | {min} ถึง {max} วอลุ่ม |
| Usual range | ช่วงที่นิยม |
| {range}. | {range} |
| Typical beers | เบียร์ทั่วไป |
| Most styles sit between {min} and {max} volumes. {high} goes up to {highMax}. | เบียร์ส่วนใหญ่อยู่ระหว่าง {min} ถึง {max} วอลุ่ม {high}ขึ้นไปได้ถึง {highMax} |
| {ml} ml | {ml} มล. |
| Custom size | กำหนดขนาดเอง |
| British ales | เอลสไตล์อังกฤษ |
| Stout and porter | สเตาต์และพอร์เตอร์ |
| American ales and IPA | เอลอเมริกันและ IPA |
| Lager and pilsner | ลาเกอร์และพิลส์เนอร์ |
| Wheat beer | เบียร์ข้าวสาลี |
| Custom | กำหนดเอง |
| (litres.empty) | ใส่ปริมาณเบียร์เป็นลิตร |
| (litres.not-number) | ปริมาณเบียร์ต้องเป็นตัวเลข |
| (litres.not-positive) | ปริมาณเบียร์ต้องมากกว่า 0 ลิตร |
| (litres.over-limit) | ปริมาณเบียร์ต้องไม่เกิน {max} ลิตร |
| (tempC.empty) | ใส่อุณหภูมิสูงสุดที่เบียร์เคยขึ้นถึง |
| (tempC.not-number) | อุณหภูมิต้องเป็นตัวเลข |
| (tempC.out-of-range) | อุณหภูมิต้องอยู่ระหว่าง {min} ถึง {max} °C |
| (targetVols.empty) | ใส่ระดับ CO2 ที่ต้องการ เป็นวอลุ่ม |
| (targetVols.not-number) | CO2 เป้าหมายต้องเป็นตัวเลข |
| (targetVols.not-positive) | CO2 เป้าหมายต้องมากกว่า 0 วอลุ่ม |
| (targetVols.over-limit) | CO2 เป้าหมายต้องไม่เกิน {max} วอลุ่ม |
| (bottleMl.empty) | ใส่ขนาดขวดเป็นมิลลิลิตร |
| (bottleMl.not-number) | ขนาดขวดต้องเป็นตัวเลข |
| (bottleMl.not-positive) | ขนาดขวดต้องมากกว่า 0 มล. |
| (bottleMl.over-limit) | ขนาดขวดต้องไม่เกิน {max} มล. |
| (bottleMl.too-big) | ขนาดขวดต้องไม่ใหญ่กว่าปริมาณเบียร์ทั้งหมด |
| (sugar.unknown) | เลือกเดกซ์โทรสหรือน้ำตาลทราย |
| (any other input problem) | ค่านี้ใช้ไม่ได้ ลองตรวจดูอีกครั้ง |

## Beer style guides (`docs/js/styles.js`)

| English | ไทย (Thai) |
|---|---|
| Low and soft. Fresh, not fizzy, so the malt and hops come first. | ซ่าน้อยและนุ่ม สดชื่นแต่ไม่ฟู่ ให้รสมอลต์และฮอปส์เด่นกว่า |
| Serving | การเสิร์ฟ |
| Cool, not cold. About 11 to 13 °C, warmer than a lager. | เย็นแต่ไม่เย็นจัด ประมาณ 11 ถึง 13 °C อุ่นกว่าลาเกอร์ |
| Bottles | ขวด |
| Standard bottles are fine. This style stays under 3.0 volumes. | ใช้ขวดธรรมดาได้ สไตล์นี้ไม่เกิน 3.0 วอลุ่ม |
| Low or high end | ค่าต่ำหรือค่าสูง |
| Go low for a soft, cask-like pint. Go high for a firmer head that lasts. | ค่าต่ำได้เบียร์นุ่มแบบเบียร์ถัง ค่าสูงได้หัวฟองแน่นที่อยู่ได้นาน |
| Moderate and smooth. Enough to hold a head, but low enough to keep the body creamy. | ซ่าปานกลางและนุ่มนวล พอให้มีหัวฟอง แต่ไม่มากจนเสียเนื้อสัมผัสครีมมี่ |
| Cool, about 10 to 13 °C. Too cold hides the roast flavours. | เย็นพอประมาณ ราว 10 ถึง 13 °C ถ้าเย็นเกินไปจะกลบรสคั่ว |
| Go low for a rich, full-bodied stout. Go high for a lighter, drier porter. | ค่าต่ำเหมาะกับสเตาต์ที่เข้มข้นและบอดี้หนา ค่าสูงเหมาะกับพอร์เตอร์ที่เบาและแห้งกว่า |
| Medium and lively. The bubbles carry the hop aroma and keep the finish crisp. | ซ่าปานกลางและสดชื่น ฟองช่วยพากลิ่นฮอปส์ขึ้นมาและทำให้จบสะอาด |
| Cold, but not ice cold. About 7 to 10 °C. | เย็นแต่ไม่ถึงกับเย็นจัด ประมาณ 7 ถึง 10 °C |
| Go low for a malty amber or a strong ale. Go high for a dry, hoppy IPA. | ค่าต่ำเหมาะกับแอมเบอร์ที่เน้นมอลต์หรือสตรองเอล ค่าสูงเหมาะกับ IPA ที่แห้งและเน้นฮอปส์ |
| Crisp and lively, with fine bubbles and a firm head. A clean, light beer tastes dull without it. | ซ่าสดชื่น ฟองละเอียด หัวฟองแน่น เบียร์ใสเบาๆ ถ้าซ่าไม่พอจะรสจืด |
| Cold, about 4 to 7 °C. | เย็น ประมาณ 4 ถึง 7 °C |
| The range is narrow. Go low for a darker, maltier lager. Go high for a pale, dry pilsner. | ช่วงนี้แคบ ค่าต่ำเหมาะกับลาเกอร์สีเข้มที่เน้นมอลต์ ค่าสูงเหมาะกับพิลส์เนอร์สีอ่อนที่แห้ง |
| High and lively. A tall, thick head carries the yeast aroma. | ซ่ามากและสดชื่น หัวฟองสูงหนาช่วยพากลิ่นยีสต์ |
| Cold, in a tall glass with room for the foam. | เย็น ในแก้วทรงสูงที่มีที่ว่างให้ฟอง |
| Standard bottles are fine only up to about 3.0 volumes. Use bottles rated for high pressure. | ขวดธรรมดารับได้แค่ราว 3.0 วอลุ่ม ให้ใช้ขวดที่ทนแรงดันสูง |
| The default sits near the low end, a safe start. Go higher for more foam, only in bottles rated for it. | ค่าเริ่มต้นอยู่ใกล้ปลายต่ำ เริ่มตรงนี้ปลอดภัย อยากได้ฟองมากขึ้นค่อยเพิ่ม และต้องใช้ขวดที่ทนแรงดันได้เท่านั้น |
| Where to start | เริ่มจากตรงไหน |
| Start from the closest style and adjust its target a little. | เริ่มจากสไตล์ที่ใกล้เคียงที่สุด แล้วปรับค่าเป้าหมายทีละนิด |
| In the glass | ในแก้ว |
| Lower feels softer. Higher feels crisper, with a bigger head. | ค่าต่ำจะนุ่มกว่า ค่าสูงจะซ่าสดชื่นกว่าและหัวฟองใหญ่กว่า |
| Standard bottles are fine up to about 3.0 volumes. Above that, use bottles rated for high pressure. | ขวดธรรมดาใช้ได้ถึงราว 3.0 วอลุ่ม ถ้าสูงกว่านั้นให้ใช้ขวดที่ทนแรงดันสูง |

## Added Sun 29 Nov (T27)

The calculator's settings link, the Copy link button and the printed bottling card. Draft Thai, for the same check as the rest of this list.

**Choices worth a second look:**
- *Bottling card* is การ์ดบรรจุขวด. Clear, or is there a word Thai homebrewers already use for a label or sheet kept with the bottles?
- *The address* (the web address in the browser bar, where the settings are kept) is ที่อยู่เว็บ. Would ลิงก์ or URL read more naturally?
- *Settings* is ค่าที่ตั้งไว้ ("the values you set"). OK?
- The printed card repeats labels from the calculator form. They are listed again below because on the card they stand alone, without "in litres" and the like.

### Calculator page, Copy link and Print (`docs/th/calculator.html`)

| English | ไทย (Thai) |
|---|---|
| Copy link | คัดลอกลิงก์ |
| Print bottling card | พิมพ์การ์ดบรรจุขวด |
| You can copy a link or print a bottling card once the calculator shows a result. | คัดลอกลิงก์หรือพิมพ์การ์ดบรรจุขวดได้ เมื่อเครื่องคำนวณแสดงผลลัพธ์แล้ว |
| Link to this calculation | ลิงก์ของการคำนวณนี้ |
| Your browser didn't copy the link. Select it here and copy it. | เบราว์เซอร์คัดลอกลิงก์ให้ไม่ได้ เลือกลิงก์ในช่องนี้แล้วคัดลอกเอง |
| The link keeps these settings in the address, so you can bookmark or share it. Nothing is stored or sent. | ลิงก์นี้เก็บค่าที่ตั้งไว้ในที่อยู่เว็บ จึงบุ๊กมาร์กหรือแชร์ได้ ไม่มีการบันทึกหรือส่งข้อมูลไปที่ไหน |

### Printed bottling card (`docs/th/calculator.html`, print only)

| English | ไทย (Thai) |
|---|---|
| Your beer | เบียร์ของคุณ |
| Beer volume | ปริมาณเบียร์ |
| litres | ลิตร |
| Highest temperature after fermentation | อุณหภูมิสูงสุดหลังหมักเสร็จ |
| Beer style | สไตล์เบียร์ |
| Target CO2 | CO2 เป้าหมาย |
| volumes | วอลุ่ม |
| Bottle size | ขนาดขวด |
| Sugar | น้ำตาล |

### Text the calculator writes while you type (`docs/js/i18n.js`)

| English | ไทย (Thai) |
|---|---|
| Link copied. | คัดลอกลิงก์แล้ว |

## Added Sun 29 Nov (T28)

The ABV calculator (`docs/th/abv.html`), the shorter calculator links in the header of every page, and one new line on the home page. Draft Thai, for the same check as the rest of this list. The ABV page's skip link, home link, menu name, JavaScript note and footer are the same as on the calculator page, so they aren't listed again.

**Choices worth a second look:**
- *Header links:* no need to check these any more. T31 (Mon 30 Nov) replaced the two calculator links, ไพรมิ่ง and ABV, with one เครื่องมือ link: see "Added Mon 30 Nov (T31)".
- *Apparent attenuation* is ค่าการย่อยน้ำตาล, with the English term in brackets on the result. Is there a word Thai homebrewers already use, such as อัตราการหมัก, or just "attenuation"?
- *Specific gravity* is ค่าความถ่วงจำเพาะ, with OG and FG in Latin letters (ค่า OG, ค่า FG). *Starting* and *final* gravity are เริ่มต้น and สุดท้าย. OK?
- *Wort* is เวิร์ต, *hydrometer* ไฮโดรมิเตอร์, *calibration temperature* อุณหภูมิสอบเทียบ, and *gravity points* (1.050 is 50 points) พอยต์. OK?
- *How strong* (alcohol) is แรงแค่ไหน. OK?
- Screen-reader line: แอลกอฮอล์ {abv} % ค่าการย่อยน้ำตาล {attenuation} % is read out a moment after typing stops, e.g. "แอลกอฮอล์ 5.25 % ค่าการย่อยน้ำตาล 80.0 %". Does it sound natural read aloud?
- (fg.above-og.corrected) is for readings the wrong way round only once each is corrected for its own temperature, e.g. OG 1.010 read at 0 °C and FG 1.010 read at 40 °C. {correctedOg} is the corrected starting gravity, e.g. 1.0081.

### ABV calculator page (`docs/th/abv.html`)

| English | ไทย (Thai) |
|---|---|
| ABV calculator · Floc Nation | คำนวณ ABV · Floc Nation |
| Work out how strong your beer is, and its apparent attenuation, from the starting and final gravity. | คำนวณว่าเบียร์แรงแค่ไหน และค่าการย่อยน้ำตาล จากค่า OG และ FG |
| ABV calculator | คำนวณ ABV |
| How strong your beer is, from its starting and final gravity. | เบียร์ของคุณแรงแค่ไหน ดูได้จากค่า OG และ FG |
| The yeast turns sugar into alcohol, so the gravity drops as the beer ferments. Two hydrometer readings, one before fermentation and one after, show how far it dropped. | ยีสต์เปลี่ยนน้ำตาลเป็นแอลกอฮอล์ ค่าความถ่วงจำเพาะจึงลดลงระหว่างหมัก วัดด้วยไฮโดรมิเตอร์สองครั้ง ก่อนหมักและหลังหมักเสร็จ ก็จะรู้ว่าลดลงไปเท่าไร |
| Your readings | ค่าที่วัดได้ |
| Starting gravity (OG) | ค่าความถ่วงจำเพาะเริ่มต้น (OG) |
| Take it once the wort is cooled and mixed, before the yeast goes in. | วัดตอนเวิร์ตเย็นลงและผสมเข้ากันดีแล้ว ก่อนใส่ยีสต์ |
| OG sample temperature in °C | อุณหภูมิตอนวัด OG เป็น °C |
| Optional. A warm sample reads low, so this corrects the reading. | ไม่ต้องใส่ก็ได้ ตัวอย่างที่อุ่นจะอ่านค่าได้ต่ำกว่าจริง ช่องนี้ช่วยปรับค่าให้ |
| Final gravity (FG) | ค่าความถ่วงจำเพาะสุดท้าย (FG) |
| Take it once two readings a few days apart match. | วัดเมื่อวัดสองครั้งห่างกันสองสามวันแล้วได้ค่าเท่ากัน |
| FG sample temperature in °C | อุณหภูมิตอนวัด FG เป็น °C |
| Optional. The final reading comes weeks after brew day, often at another temperature. | ไม่ต้องใส่ก็ได้ ค่า FG วัดหลังวันต้มหลายสัปดาห์ อุณหภูมิจึงมักไม่เท่าเดิม |
| Hydrometer calibration temperature in °C | อุณหภูมิสอบเทียบของไฮโดรมิเตอร์ เป็น °C |
| Usually 20 °C. It says on the hydrometer or its box. | ส่วนใหญ่คือ 20 °C ดูได้ที่ตัวไฮโดรมิเตอร์หรือที่กล่อง |
| Your beer | เบียร์ของคุณ |
| Alcohol by volume (ABV) | แอลกอฮอล์ (ABV) |
| Apparent attenuation | ค่าการย่อยน้ำตาล (apparent attenuation) |
| % (percent) | เปอร์เซ็นต์ |
| Apparent attenuation is how much of the starting gravity the yeast used up: 1.050 down to 1.010 is 40 of 50 points, or 80 %. Most beers finish between about 65 and 85 %. | ค่าการย่อยน้ำตาลบอกว่ายีสต์กินน้ำตาลไปแค่ไหน วัดจากค่าความถ่วงจำเพาะที่ลดลง เช่น จาก 1.050 ลงมาเหลือ 1.010 คือลดลง 40 จาก 50 พอยต์ หรือ 80 % เบียร์ส่วนใหญ่จบที่ราว 65 ถึง 85 % |
| ABV is (OG − FG) × 131.25, the formula most homebrew calculators use. | ค่า ABV คิดจาก (OG − FG) × 131.25 เป็นสูตรที่เครื่องคำนวณสำหรับโฮมบรูว์ส่วนใหญ่ใช้ |

### Header links on every page (`docs/th/index.html`, `docs/th/calculator.html`, `docs/th/abv.html`)

No longer on the site. T31 (Mon 30 Nov) replaced Priming (ไพรมิ่ง) and ABV with one Tools link, เครื่องมือ: see "Added Mon 30 Nov (T31)" below.

### Home page copy (`docs/th/index.html`)

The new line is also in the home page copy table above, in page order. "ABV calculator" is the link.

| English | ไทย (Thai) |
|---|---|
| Fermentation finished? The ABV calculator works out how strong your beer is from the starting and final gravity. | ถ้าหมักเสร็จแล้ว เครื่องคำนวณ ABV จะบอกว่าเบียร์ของคุณแรงแค่ไหน จากค่า OG และ FG |
| ABV calculator | เครื่องคำนวณ ABV |

### Text the ABV calculator writes while you type (`docs/js/i18n.js`)

| English | ไทย (Thai) |
|---|---|
| starting gravity | ค่า OG |
| final gravity | ค่า FG |
| Fill in the {fields} to see the ABV. | กรอก{fields} เพื่อดูค่า ABV |
| Corrected for temperature: OG {og}, FG {fg}. | ค่าที่ปรับตามอุณหภูมิแล้ว: OG {og} FG {fg} |
| Attenuation is below {percent} %, low for most beers. Check your readings. If they are right, fermentation may not have finished. | ค่าการย่อยน้ำตาลต่ำกว่า {percent} % ซึ่งต่ำสำหรับเบียร์ส่วนใหญ่ ลองตรวจค่าที่วัดอีกครั้ง ถ้าค่าถูกต้อง การหมักอาจยังไม่จบ |
| Attenuation is above {percent} %: the final gravity is below 1.000. Very dry beers can get there, but check your readings. | ค่าการย่อยน้ำตาลเกิน {percent} % แปลว่าค่า FG ต่ำกว่า 1.000 เบียร์ที่แห้งมากเป็นแบบนี้ได้ แต่ลองตรวจค่าที่วัดอีกครั้ง |
| {abv} % ABV, {attenuation} % apparent attenuation. | แอลกอฮอล์ {abv} % ค่าการย่อยน้ำตาล {attenuation} % |
| (og.empty) | ใส่ค่า OG เช่น 1.050 |
| (og.not-number) | ค่า OG ต้องเป็นตัวเลข เช่น 1.050 |
| (og.points) | เขียนค่าเป็น {gravity} ไม่ใช่ {points} |
| (og.out-of-range) | ค่า OG ต้องมากกว่า {min} และไม่เกิน {max} |
| (og.corrected-too-low) | หลังปรับตามอุณหภูมิแล้ว ค่า OG ต้องมากกว่า {min} |
| (fg.empty) | ใส่ค่า FG เช่น 1.010 |
| (fg.not-number) | ค่า FG ต้องเป็นตัวเลข เช่น 1.010 |
| (fg.points) | เขียนค่าเป็น {gravity} ไม่ใช่ {points} |
| (fg.out-of-range) | ค่า FG ต้องอยู่ระหว่าง {min} ถึง {max} |
| (fg.above-og) | ค่า FG ต้องไม่สูงกว่าค่า OG |
| (fg.above-og.corrected) | หลังปรับตามอุณหภูมิแล้ว ค่า FG สูงกว่าค่า OG ({correctedOg}) ลองตรวจค่าที่วัดและอุณหภูมิอีกครั้ง |
| (ogTempC.not-number) | อุณหภูมิตอนวัด OG ต้องเป็นตัวเลข |
| (ogTempC.out-of-range) | อุณหภูมิตอนวัด OG ต้องอยู่ระหว่าง {min} ถึง {max} °C |
| (fgTempC.not-number) | อุณหภูมิตอนวัด FG ต้องเป็นตัวเลข |
| (fgTempC.out-of-range) | อุณหภูมิตอนวัด FG ต้องอยู่ระหว่าง {min} ถึง {max} °C |
| (calibrationTempC.not-number) | อุณหภูมิสอบเทียบต้องเป็นตัวเลข |
| (calibrationTempC.out-of-range) | อุณหภูมิสอบเทียบต้องอยู่ระหว่าง {min} ถึง {max} °C |

## Added Sun 29 Nov (T32)

The keg carbonation calculator (`docs/th/keg.html`) and one new line on the priming calculator that links to it. Draft Thai, for the same check as the rest of this list. The keg page's skip link, home link, menu, JavaScript note and footer are the same as on the calculator page, and so are the beer style menu, its hint, the target CO2 field (label, hint, วอลุ่ม) and the style names, so they aren't listed again.

**Choices worth a second look:**
- *Keg* is ถังเคก and *force carbonating in the keg* is อัดแก๊ส, so the page title is คำนวณแรงดันอัดแก๊สถังเคก. Clear, or a little long for a title?
- *Regulator* (the CO2 regulator on the gas bottle) is ตัวปรับแรงดัน, and *gauge* is เกจ. Do Bangkok homebrewers and shops say เรกกูเลเตอร์ or หัวปรับแรงดัน instead?
- Units: *bar* is บาร์ and *psi* stays psi, as gauges print it.
- "The beer carbonates as it sits" is เบียร์จะค่อยๆ ซ่าขึ้นระหว่างที่พักไว้, using ซ่า as the priming page does. OK?
- Screen-reader line: ตั้งตัวปรับแรงดันไว้ที่ {bar} บาร์ หรือ {psi} psi is read out a moment after typing stops, e.g. "ตั้งตัวปรับแรงดันไว้ที่ 0.74 บาร์ หรือ 10.8 psi". Does it sound natural read aloud?
- In the "fill in" prompt the target is ค่า CO2 เป้าหมาย (with ค่า, as ค่า OG on the ABV page), so the prompt doesn't run กรอก straight into CO2.

**Changed after the review (Sun 29 Nov), worth a second look:**
- The no-pressure line (shown instead of a figure when the keg is so cold that the beer reaches the target with the gauge at 0) is new: ที่อุณหภูมินี้ เบียร์จะรับ CO2 จนถึงระดับนี้ แม้ไม่มีแรงดันที่เกจเลย … It must not read as "no gas needed": the beer still needs the gas connected. Does จนถึง read as "takes up until it reaches"? Is แม้ไม่มีแรงดันที่เกจเลย natural, or is แม้เข็มเกจจะอยู่ที่ศูนย์ ("even with the needle at zero") better? *As low as it goes* is ต่ำที่สุดเท่าที่ตั้งได้. The screen reader reads the same line.
- The warm-keg note is new. It shows just above the figures when the setting is over 2.00 bar, as for most targets in a keg at Bangkok room temperature: ตรวจดูว่าถังเคก ตัวปรับแรงดัน และข้อต่อต่างๆ ทนแรงดันระดับนี้ได้ … *Rated for* is ทนแรงดัน, as ขวดที่ทนแรงดันสูง on the priming page. *Fittings* is ข้อต่อ: do Bangkok homebrewers say ฟิตติ้ง instead? *Chilling the keg* is แช่ถังเคกให้เย็นลง. Calm enough, with no alarm in it?
- When the warm-keg note first shows, the screen reader reads it once after the figures, e.g. for 2.4 volumes at 30 °C "ตั้งตัวปรับแรงดันไว้ที่ 2.52 บาร์ หรือ 36.6 psi ตรวจดูว่าถังเคก …". Does it sound natural read aloud?
- The last sentence of the note under the results now says what the page shows, "Colder beer needs a lower setting": เบียร์ที่เย็นกว่าใช้แรงดันต่ำกว่า. OK, or ตั้งแรงดันต่ำกว่า?

### Keg carbonation page (`docs/th/keg.html`)

| English | ไทย (Thai) |
|---|---|
| Keg carbonation calculator · Floc Nation | คำนวณแรงดันอัดแก๊สถังเคก · Floc Nation |
| Work out the regulator pressure that carbonates your beer in the keg, from the target CO2 and the keg temperature. | คำนวณแรงดันที่ต้องตั้งที่ตัวปรับแรงดัน เพื่ออัดแก๊สเบียร์ในถังเคก จากค่า CO2 เป้าหมายและอุณหภูมิถังเคก |
| Keg carbonation calculator | คำนวณแรงดันอัดแก๊สถังเคก |
| What to set the regulator to, so the beer in your keg reaches the CO2 level you want. | ตั้งตัวปรับแรงดันไว้เท่าไร เบียร์ในถังเคกถึงจะได้ระดับ CO2 ที่ต้องการ |
| Beer in a keg takes up CO2 from the gas above it until the two balance. Colder beer holds more CO2 at the same pressure, so the setting depends on the keg temperature as well as the target. | เบียร์ในถังเคกจะค่อยๆ ดูดซับ CO2 จากแก๊สเหนือผิวเบียร์ จนกว่าทั้งสองจะสมดุลกัน เบียร์ที่เย็นกว่าเก็บ CO2 ได้มากกว่าที่แรงดันเท่ากัน ค่าที่ต้องตั้งจึงขึ้นอยู่กับอุณหภูมิถังเคกด้วย ไม่ใช่แค่ค่าเป้าหมาย |
| Bottling instead? The priming-sugar calculator works out how much sugar to add. | ถ้าจะบรรจุขวดแทน เครื่องคำนวณน้ำตาลไพรมิ่ง จะบอกว่าต้องใส่น้ำตาลเท่าไร |
| priming-sugar calculator (the link) | เครื่องคำนวณน้ำตาลไพรมิ่ง |
| Keg temperature in °C | อุณหภูมิถังเคก เป็น °C |
| How cold the beer in the keg is. Usually your fridge setting. | เบียร์ในถังเคกเย็นแค่ไหน ส่วนใหญ่คืออุณหภูมิที่ตั้งตู้เย็นไว้ |
| Regulator setting | แรงดันที่ต้องตั้ง |
| Set the regulator to | ตั้งตัวปรับแรงดันไว้ที่ |
| bar | บาร์ |
| On a psi gauge | ถ้าเกจเป็น psi |
| Set the regulator, keep the keg at this temperature and give it about a week. The beer carbonates as it sits. Colder beer needs a lower setting. | ตั้งตัวปรับแรงดันตามนี้ เก็บถังเคกไว้ที่อุณหภูมินี้ แล้วรอประมาณหนึ่งสัปดาห์ เบียร์จะค่อยๆ ซ่าขึ้นระหว่างที่พักไว้ เบียร์ที่เย็นกว่าใช้แรงดันต่ำกว่า |
| The pressure comes from the formula behind the usual keg carbonation charts. 1 psi is 0.0689 bar. | แรงดันคิดจากสูตรเดียวกับตารางอัดแก๊สถังเคกที่ใช้กันทั่วไป 1 psi เท่ากับ 0.0689 บาร์ |

### Calculator page, the line to the keg calculator (`docs/th/calculator.html`)

| English | ไทย (Thai) |
|---|---|
| Kegging instead? The keg carbonation calculator gives the regulator pressure. | ถ้าจะใส่ถังเคกแทน เครื่องคำนวณแรงดันอัดแก๊สถังเคก จะบอกว่าต้องตั้งแรงดันเท่าไร |
| keg carbonation calculator (the link) | เครื่องคำนวณแรงดันอัดแก๊สถังเคก |

### Text the keg calculator writes while you type (`docs/js/i18n.js`)

| English | ไทย (Thai) |
|---|---|
| target CO2 | ค่า CO2 เป้าหมาย |
| keg temperature | อุณหภูมิถังเคก |
| Fill in the {fields} to see the regulator pressure. | กรอก{fields} เพื่อดูแรงดันที่ต้องตั้ง |
| At this temperature the beer takes up this much CO2 even with no pressure on the gauge. Set the regulator as low as it goes. The beer ends up a little above the target. | ที่อุณหภูมินี้ เบียร์จะรับ CO2 จนถึงระดับนี้ แม้ไม่มีแรงดันที่เกจเลย ตั้งตัวปรับแรงดันให้ต่ำที่สุดเท่าที่ตั้งได้ เบียร์จะได้ CO2 สูงกว่าค่าเป้าหมายเล็กน้อย |
| Check that your keg, regulator and fittings are rated for this pressure. Chilling the keg brings the setting down a lot. | ตรวจดูว่าถังเคก ตัวปรับแรงดัน และข้อต่อต่างๆ ทนแรงดันระดับนี้ได้ ถ้าแช่ถังเคกให้เย็นลง แรงดันที่ต้องตั้งจะลดลงมาก |
| Set the regulator to {bar} bar, or {psi} psi. | ตั้งตัวปรับแรงดันไว้ที่ {bar} บาร์ หรือ {psi} psi |
| (targetVols.empty) | ใส่ระดับ CO2 ที่ต้องการ เป็นวอลุ่ม |
| (targetVols.not-number) | CO2 เป้าหมายต้องเป็นตัวเลข |
| (targetVols.out-of-range) | CO2 เป้าหมายต้องอยู่ระหว่าง {min} ถึง {max} วอลุ่ม ซึ่งเป็นช่วงที่สูตรนี้ใช้ได้ |
| (tempC.empty) | ใส่อุณหภูมิถังเคก เป็น °C |
| (tempC.not-number) | อุณหภูมิถังเคกต้องเป็นตัวเลข |
| (tempC.out-of-range) | อุณหภูมิถังเคกต้องอยู่ระหว่าง {min} ถึง {max} °C |

## Added Sun 29 Nov (T33)

The refractometer calculator (`docs/th/refractometer.html`) and one new line on the ABV calculator that links to it. Draft Thai, for the same check as the rest of this list. The refractometer page's skip link, home link, menu, JavaScript note and footer are the same as on the calculator page. Its headings (ค่าที่วัดได้, เบียร์ของคุณ), the four result labels (OG, FG, ABV and apparent attenuation) and เปอร์เซ็นต์ are the ABV page's, so they aren't listed again.

**Choices worth a second look:**
- *Refractometer* is รีแฟรกโตมิเตอร์, and the page title is คำนวณค่าจากรีแฟรกโตมิเตอร์. Some Thai shops sell it as เครื่องวัดความหวาน (Brix meter). Would that read more naturally to Bangkok homebrewers, or sound like a tool for fruit?
- *Brix* is บริกซ์: ค่าบริกซ์เริ่มต้น and ค่าบริกซ์สุดท้าย, like ค่าความถ่วงจำเพาะเริ่มต้น and สุดท้าย on the ABV page. The unit after the two Brix fields stays °Bx, as refractometers print it. OK, or บริกซ์ there too?
- *Wort correction factor* is ค่าปรับแก้เวิร์ต, with the English term in brackets on the label, as with apparent attenuation on the ABV page. Is there a word Thai homebrewers already use?
- *Corrected for alcohol* is ปรับแก้เพื่อหักผลของแอลกอฮอล์ ("adjusted to take out the effect of the alcohol"), and *throws the reading off* is ทำให้ค่าที่อ่านได้เพี้ยน. Clear?
- Screen-reader lines: ค่า OG {og} before fermentation, and ค่า OG {og} ค่า FG {fg} แอลกอฮอล์ {abv} % ค่าการย่อยน้ำตาล {attenuation} % with a final reading, are read out a moment after typing stops, e.g. "ค่า OG 1.0485 ค่า FG 1.0125 แอลกอฮอล์ 4.72 % ค่าการย่อยน้ำตาล 74.2 %". Do they sound natural read aloud?
- (originalBrix.gravity) and (finalBrix.gravity) are for a gravity reading such as 1.050 typed in a Brix field. Both have the same Thai, with 12.5 as the example, as the English does.
- (finalBrix.fg-too-low) and (finalBrix.fg-above-og) are for two Brix readings that together give a final gravity the formula can't sensibly give: below {min} (0.980), or above the starting gravity.
- The lines with a link in the middle are listed whole first, then in the parts the page splits them into: before the link, the link, after the link.

### Refractometer page (`docs/th/refractometer.html`)

| English | ไทย (Thai) |
|---|---|
| Refractometer calculator · Floc Nation | คำนวณค่าจากรีแฟรกโตมิเตอร์ · Floc Nation |
| Turn refractometer Brix readings into gravity, and correct the final reading for alcohol to work out the ABV. | แปลงค่าบริกซ์จากรีแฟรกโตมิเตอร์เป็นค่าความถ่วงจำเพาะ และปรับแก้ค่าที่วัดหลังหมักเพื่อหักผลของแอลกอฮอล์ แล้วหาค่า ABV |
| Refractometer calculator | คำนวณค่าจากรีแฟรกโตมิเตอร์ |
| Gravity from your refractometer's Brix readings, and the ABV once the beer has fermented. | ค่าความถ่วงจำเพาะจากค่าบริกซ์ที่อ่านได้จากรีแฟรกโตมิเตอร์ และค่า ABV เมื่อเบียร์หมักเสร็จแล้ว |
| A refractometer needs only a few drops, so a reading takes seconds. Before fermentation the Brix converts straight to a gravity. After fermentation the alcohol throws the reading off, so the final reading needs a correction, worked out from both readings. | รีแฟรกโตมิเตอร์ใช้ตัวอย่างแค่ไม่กี่หยด อ่านค่าได้ในไม่กี่วินาที ก่อนหมัก ค่าบริกซ์แปลงเป็นค่าความถ่วงจำเพาะได้ตรงๆ หลังหมัก แอลกอฮอล์ทำให้ค่าที่อ่านได้เพี้ยน ค่าที่วัดหลังหมักจึงต้องปรับแก้ โดยคิดจากค่าที่วัดทั้งสองครั้ง |
| Using a hydrometer? The ABV calculator takes gravity readings. | ถ้าวัดด้วยไฮโดรมิเตอร์ เครื่องคำนวณ ABV ใช้ค่าความถ่วงจำเพาะได้เลย |
| Using a hydrometer? The (before the link) | ถ้าวัดด้วยไฮโดรมิเตอร์ |
| ABV calculator (the link) | เครื่องคำนวณ ABV |
| takes gravity readings. (after the link) | ใช้ค่าความถ่วงจำเพาะได้เลย |
| Original Brix | ค่าบริกซ์เริ่มต้น |
| Read it on brew day, once the wort is cooled and mixed, before the yeast goes in. | วัดในวันต้ม ตอนเวิร์ตเย็นลงและผสมเข้ากันดีแล้ว ก่อนใส่ยีสต์ |
| Final Brix | ค่าบริกซ์สุดท้าย |
| Optional. Leave it blank until the beer has fermented: with equal readings the formula shows a small ABV that isn't there. | ไม่ต้องใส่ก็ได้ ปล่อยว่างไว้จนกว่าเบียร์จะหมักเสร็จ ถ้าสองค่าเท่ากัน สูตรนี้จะแสดงค่า ABV เล็กน้อยทั้งที่ยังไม่มีแอลกอฮอล์ |
| Wort correction factor | ค่าปรับแก้เวิร์ต (wort correction factor) |
| Usually between 1.02 and 1.06. 1.04 is a common starting point. | ส่วนใหญ่อยู่ระหว่าง 1.02 ถึง 1.06 ค่า 1.04 เป็นจุดเริ่มต้นที่ใช้กันทั่วไป |
| The final reading is corrected for alcohol from both readings, with the formula most refractometer calculators use. ABV is (OG − FG) × 131.25, as on the ABV calculator. | ค่าที่วัดหลังหมักจะถูกปรับแก้เพื่อหักผลของแอลกอฮอล์ โดยใช้ค่าที่วัดทั้งสองครั้ง ด้วยสูตรที่เครื่องคำนวณรีแฟรกโตมิเตอร์ส่วนใหญ่ใช้ ค่า ABV คิดจาก (OG − FG) × 131.25 เหมือนในเครื่องคำนวณ ABV |
| Wort isn't plain sugar water, so a refractometer reads it a little high. The correction factor makes up the difference: each Brix reading is divided by it. | เวิร์ตไม่ใช่น้ำเชื่อมน้ำตาลล้วน รีแฟรกโตมิเตอร์จึงอ่านค่าได้สูงกว่าจริงเล็กน้อย ค่าปรับแก้เวิร์ตชดเชยส่วนต่างนี้ โดยนำค่าบริกซ์แต่ละค่ามาหารด้วยค่านี้ |

### ABV calculator page, the line to the refractometer calculator (`docs/th/abv.html`)

| English | ไทย (Thai) |
|---|---|
| Using a refractometer? The refractometer calculator converts Brix and corrects the final reading. | ถ้าวัดด้วยรีแฟรกโตมิเตอร์ เครื่องคำนวณรีแฟรกโตมิเตอร์ จะแปลงค่าบริกซ์ และปรับแก้ค่าที่วัดหลังหมักให้ |
| Using a refractometer? The (before the link) | ถ้าวัดด้วยรีแฟรกโตมิเตอร์ |
| refractometer calculator (the link) | เครื่องคำนวณรีแฟรกโตมิเตอร์ |
| converts Brix and corrects the final reading. (after the link) | จะแปลงค่าบริกซ์ และปรับแก้ค่าที่วัดหลังหมักให้ |

### Text the refractometer calculator writes while you type (`docs/js/i18n.js`)

| English | ไทย (Thai) |
|---|---|
| original Brix | ค่าบริกซ์เริ่มต้น |
| Fill in the {fields} to see the gravity. | กรอก{fields} เพื่อดูค่าความถ่วงจำเพาะ |
| Starting gravity {og}. | ค่า OG {og} |
| Starting gravity {og}, final gravity {fg}, {abv} % ABV, {attenuation} % apparent attenuation. | ค่า OG {og} ค่า FG {fg} แอลกอฮอล์ {abv} % ค่าการย่อยน้ำตาล {attenuation} % |
| (originalBrix.empty) | ใส่ค่าบริกซ์เริ่มต้น เช่น 12.5 |
| (originalBrix.not-number) | ค่าบริกซ์เริ่มต้นต้องเป็นตัวเลข เช่น 12.5 |
| (originalBrix.gravity) | ค่านี้ดูเหมือนค่าความถ่วงจำเพาะ ใส่ค่าบริกซ์แทน เช่น 12.5 |
| (originalBrix.out-of-range) | ค่าบริกซ์เริ่มต้นต้องมากกว่า {min} และไม่เกิน {max} |
| (finalBrix.not-number) | ค่าบริกซ์สุดท้ายต้องเป็นตัวเลข เช่น 6.5 |
| (finalBrix.gravity) | ค่านี้ดูเหมือนค่าความถ่วงจำเพาะ ใส่ค่าบริกซ์แทน เช่น 12.5 |
| (finalBrix.out-of-range) | ค่าบริกซ์สุดท้ายต้องอยู่ระหว่าง {min} ถึง {max} |
| (finalBrix.above-original) | ค่าบริกซ์สุดท้ายต้องไม่สูงกว่าค่าบริกซ์เริ่มต้น |
| (finalBrix.fg-too-low) | ค่าที่วัดได้ทั้งสองค่าให้ค่า FG ต่ำกว่า {min} ลองตรวจค่าบริกซ์ทั้งสองอีกครั้ง |
| (finalBrix.fg-above-og) | ค่าที่วัดได้ทั้งสองค่าให้ค่า FG สูงกว่าค่า OG ลองตรวจค่าบริกซ์ทั้งสองอีกครั้ง |
| (correctionFactor.not-number) | ค่าปรับแก้เวิร์ตต้องเป็นตัวเลข เช่น 1.04 |
| (correctionFactor.out-of-range) | ค่าปรับแก้เวิร์ตต้องอยู่ระหว่าง {min} ถึง {max} |

## Added Mon 30 Nov (T36)

No new Thai. With a final reading, the refractometer page (`docs/th/refractometer.html`) now shows the ABV page's two attenuation notes, word for word, when the attenuation shown is below 50 % or above 100 %. They are the "Attenuation is below {percent} %" and "Attenuation is above {percent} %" rows in the T28 table for `docs/js/i18n.js` above, so they aren't listed again.

**Worth a second look:**
- The notes now also follow Brix readings. Does ลองตรวจค่าที่วัดอีกครั้ง read as well for a refractometer reading as for a hydrometer reading?
- On the refractometer page the screen reader reads a note once, when it first shows, after the four figures, e.g. "ค่า OG 1.0485 ค่า FG 0.9805 แอลกอฮอล์ 8.92 % ค่าการย่อยน้ำตาล 140.3 % ค่าการย่อยน้ำตาลเกิน 100 % …". Does it sound natural read aloud?

## Added Mon 30 Nov (T31)

The Tools page (`docs/th/tools.html`), the shorter menu on every page and one new line on the home page. Draft Thai, for the same check as the rest of this list. The Tools page's skip link, home link, menu name and footer are the same as on the calculator page, so they aren't listed again. The four tool names and the line under each are the tools' own page headings and opening lines, word for word. They are listed again below so the page can be read in one place, but they need no new check.

**Choices worth a second look:**
- *Tools* (the menu link, the page heading and the browser tab) is เครื่องมือ, the word the tagline and the hero already use for the tools Floc Nation builds. Clear as a menu item next to หน้าแรก? Every tool on the page is a calculator for now (เครื่องคำนวณ), but a unit converter and a printable brew day sheet are coming, so เครื่องมือ is the wider word.
- The tool names are the pages' own headings, which start with คำนวณ ("work out"), e.g. คำนวณ ABV. In a list of tools, would เครื่องคำนวณ ABV ("ABV calculator") read better? If so, the page headings would change with them.
- *Brew day, fermentation, bottling and kegging* is วันต้ม ช่วงหมัก ตอนบรรจุขวด และตอนใส่ถังเคก, and *Pick the one for the step you're on* is เลือกตัวที่ตรงกับขั้นตอนที่คุณทำอยู่. OK?
- Home page line: the link is หน้าเครื่องมือ ("the Tools page"), with a space on each side, so the line reads ถ้าจะใส่ถังเคก หรือวัดด้วยรีแฟรกโตมิเตอร์ หน้าเครื่องมือ มีเครื่องคำนวณสำหรับงานนั้น และเครื่องมืออื่นๆ ทั้งหมด. Natural, or is ดูได้ที่หน้าเครื่องมือ ("see the Tools page") better? *Those calculators* is เครื่องคำนวณสำหรับงานนั้น ("the calculators for that job").
- On the calculator, ABV, keg and refractometer pages, a screen reader says the เครื่องมือ link is the current item, because those pages are part of the tools section. There are no Thai words for this on the page: the screen reader adds its own.

### Header links on every page (`docs/th/*.html`)

The menu now reads หน้าแรก · เครื่องมือ · English. หน้าแรก is listed under the home page above.

| English | ไทย (Thai) |
|---|---|
| Tools | เครื่องมือ |

### Tools page (`docs/th/tools.html`)

The description and the opening line changed in T35 (Mon 30 Nov), when the brew day sheet joined the list. The rows below are the new ones. They are listed for checking under "Added Mon 30 Nov (T35)".

| English | ไทย (Thai) |
|---|---|
| Tools · Floc Nation | เครื่องมือ · Floc Nation |
| Tools for home brewing: priming sugar, ABV, keg carbonation and refractometer calculators, a unit converter and a brew day sheet. | เครื่องมือสำหรับคนต้มเบียร์เอง ทั้งเครื่องคำนวณน้ำตาลไพรมิ่ง ABV แรงดันอัดแก๊สถังเคก ค่าจากรีแฟรกโตมิเตอร์ ตัวแปลงหน่วย และใบบันทึกวันต้ม |
| Tools | เครื่องมือ |
| Tools for the recipe, brew day, fermentation, bottling and kegging. Pick the one for the step you're on. | เครื่องมือสำหรับตอนอ่านสูตร วันต้ม ช่วงหมัก ตอนบรรจุขวด และตอนใส่ถังเคก เลือกตัวที่ตรงกับขั้นตอนที่คุณทำอยู่ |
| Priming-sugar calculator | คำนวณน้ำตาลไพรมิ่ง |
| How much sugar to add at bottling, for the whole batch and for each bottle. | ต้องใส่น้ำตาลเท่าไรตอนบรรจุขวด ทั้งแบตช์และต่อขวด |
| ABV calculator | คำนวณ ABV |
| How strong your beer is, from its starting and final gravity. | เบียร์ของคุณแรงแค่ไหน ดูได้จากค่า OG และ FG |
| Keg carbonation calculator | คำนวณแรงดันอัดแก๊สถังเคก |
| What to set the regulator to, so the beer in your keg reaches the CO2 level you want. | ตั้งตัวปรับแรงดันไว้เท่าไร เบียร์ในถังเคกถึงจะได้ระดับ CO2 ที่ต้องการ |
| Refractometer calculator | คำนวณค่าจากรีแฟรกโตมิเตอร์ |
| Gravity from your refractometer's Brix readings, and the ABV once the beer has fermented. | ค่าความถ่วงจำเพาะจากค่าบริกซ์ที่อ่านได้จากรีแฟรกโตมิเตอร์ และค่า ABV เมื่อเบียร์หมักเสร็จแล้ว |

### Home page copy (`docs/th/index.html`)

The new line is also in the home page copy table above, in page order. It is listed whole first, then in the parts the page splits it into: before the link, the link, after the link.

| English | ไทย (Thai) |
|---|---|
| Kegging, or using a refractometer? The Tools page has those calculators, and all the others. | ถ้าจะใส่ถังเคก หรือวัดด้วยรีแฟรกโตมิเตอร์ หน้าเครื่องมือ มีเครื่องคำนวณสำหรับงานนั้น และเครื่องมืออื่นๆ ทั้งหมด |
| Kegging, or using a refractometer? The (before the link) | ถ้าจะใส่ถังเคก หรือวัดด้วยรีแฟรกโตมิเตอร์ |
| Tools page (the link) | หน้าเครื่องมือ |
| has those calculators, and all the others. (after the link) | มีเครื่องคำนวณสำหรับงานนั้น และเครื่องมืออื่นๆ ทั้งหมด |

## Added Mon 30 Nov (T34)

The unit converter (`docs/th/units.html`) and its card on the Tools page. Draft Thai, for the same check as the rest of this list. The converter page's skip link, home link, menu and footer are the same as on the calculator page, so they aren't listed again.

**Choices worth a second look:**
- *Unit converter* is แปลงหน่วย ("convert units"): it starts with a verb, like the other tool names (คำนวณ ABV). The JavaScript note calls it ตัวแปลงหน่วย. OK?
- *US units* is หน่วยอเมริกัน and *US recipes* สูตรอเมริกัน. *US gallon* is แกลลอนสหรัฐ and *UK gallon* แกลลอนอังกฤษ. Clear?
- The unit after each box stays in Latin letters, as recipes and gauges print it: °C, °F, L, gal, g, oz, lb, bar, psi, SG and °P. The label above each box gives the unit in Thai. Or should the boxes show Thai units (ลิตร, กรัม, บาร์), as the priming and keg calculators do?
- *Gravity* (the card heading) is ความถ่วงจำเพาะ, and the box is ค่าความถ่วงจำเพาะ. *Degrees Plato* is องศาเพลโต. Do Thai homebrewers say เพลโต?
- *psi* on the label is ปอนด์ต่อตารางนิ้ว (pounds per square inch), and the screen reader says it in those words too. In the error messages it stays psi, as on the keg calculator. OK?
- *Hops* is ฮอปส์ and *malt* is มอลต์. *From the freezer to the boil* is ตั้งแต่ในช่องแช่แข็งจนถึงจุดเดือด. Natural?
- The error messages name the box with its unit in brackets, e.g. อุณหภูมิ (°C) ต้องเป็นตัวเลข เช่น 20. A figure below 0 is written with a plain hyphen, e.g. -20, so it can be typed into the box as it is.
- Screen-reader lines: only the figures that filled in, read out a moment after typing stops, e.g. "20.0 องศาเซลเซียส", or for weight "453.6 กรัม หรือ 16.00 ออนซ์". Do they sound natural read aloud?
- (sg.points) is for a gravity written in points, such as 1050 for 1.050. It has the ABV calculator's Thai.

### Unit converter page (`docs/th/units.html`)

| English | ไทย (Thai) |
|---|---|
| Unit converter · Floc Nation | แปลงหน่วย · Floc Nation |
| Convert the US units in a recipe to metric and back: °F, US gallons, ounces, pounds, psi and degrees Plato. | แปลงหน่วยแบบอเมริกันในสูตรเบียร์เป็นหน่วยเมตริก และแปลงกลับได้ ทั้ง °F แกลลอนสหรัฐ ออนซ์ ปอนด์ psi และองศาเพลโต |
| Unit converter | แปลงหน่วย |
| Metric figures for a recipe written in US units: temperature, volume, weight, pressure and gravity. | ตัวเลขแบบเมตริกสำหรับสูตรที่เขียนด้วยหน่วยอเมริกัน ทั้งอุณหภูมิ ปริมาตร น้ำหนัก แรงดัน และความถ่วงจำเพาะ |
| Type a figure in any box and the matching boxes fill in. What you type stays as it is. The figures that fill in are rounded. | พิมพ์ตัวเลขลงช่องไหนก็ได้ ช่องที่คู่กันจะเติมตัวเลขให้เอง ตัวเลขที่คุณพิมพ์จะอยู่ตามเดิม ส่วนตัวเลขที่เติมให้จะปัดเศษแล้ว |
| The converter needs JavaScript. Turn it on to see the figures. | ตัวแปลงหน่วยนี้ต้องใช้ JavaScript เปิดใช้งานก่อนเพื่อดูตัวเลข |
| Temperature | อุณหภูมิ |
| From the freezer to the boil. | ตั้งแต่ในช่องแช่แข็งจนถึงจุดเดือด |
| Degrees Celsius | องศาเซลเซียส |
| Degrees Fahrenheit | องศาฟาเรนไฮต์ |
| Volume | ปริมาตร |
| These are US gallons. A UK gallon is bigger: 4.546 litres. | ช่องนี้เป็นแกลลอนสหรัฐ แกลลอนอังกฤษใหญ่กว่า คือ 4.546 ลิตร |
| Litres | ลิตร |
| US gallons | แกลลอนสหรัฐ |
| Weight | น้ำหนัก |
| US recipes give hops in ounces and malt in pounds. A pound is 16 ounces. | สูตรอเมริกันมักบอกน้ำหนักฮอปส์เป็นออนซ์ และมอลต์เป็นปอนด์ 1 ปอนด์เท่ากับ 16 ออนซ์ |
| Grams | กรัม |
| Ounces | ออนซ์ |
| Pounds | ปอนด์ |
| Pressure | แรงดัน |
| For the regulator. Many gauges show both. | ใช้ตั้งตัวปรับแรงดัน เกจหลายรุ่นแสดงทั้งสองหน่วย |
| Bar | บาร์ |
| Pounds per square inch | ปอนด์ต่อตารางนิ้ว |
| Gravity | ความถ่วงจำเพาะ |
| Write gravity like 1.050. Some recipes give degrees Plato instead. | เขียนค่าความถ่วงจำเพาะแบบ 1.050 บางสูตรใช้องศาเพลโตแทน |
| Specific gravity | ค่าความถ่วงจำเพาะ |
| Degrees Plato | องศาเพลโต |
| °C is (°F − 32) × 5 ÷ 9. 1 US gallon is 3.785411784 litres. 1 ounce is 28.349523125 grams and 1 pound is 453.59237 grams. 1 psi is 0.0689475729 bar. | °C เท่ากับ (°F − 32) × 5 ÷ 9 ส่วน 1 แกลลอนสหรัฐเท่ากับ 3.785411784 ลิตร 1 ออนซ์เท่ากับ 28.349523125 กรัม 1 ปอนด์เท่ากับ 453.59237 กรัม และ 1 psi เท่ากับ 0.0689475729 บาร์ |
| Gravity and Plato use the formulas most brewing calculators use. Above about 1.110 the two drift apart a little. A strong wort converted there and back can come out slightly different. | ค่าความถ่วงจำเพาะกับองศาเพลโตใช้สูตรที่เครื่องคำนวณสำหรับต้มเบียร์ส่วนใหญ่ใช้ เมื่อค่าเกินประมาณ 1.110 สองสูตรนี้จะเริ่มให้ค่าต่างกันเล็กน้อย เวิร์ตที่เข้มข้นมากถ้าแปลงไปแล้วแปลงกลับ ตัวเลขอาจคลาดเคลื่อนเล็กน้อย |

### Tools page, the unit converter's card (`docs/th/tools.html`)

The converter's name and line are its page's own heading and opening line, listed above, so they need no new check.

| English | ไทย (Thai) |
|---|---|
| Unit converter | แปลงหน่วย |
| Metric figures for a recipe written in US units: temperature, volume, weight, pressure and gravity. | ตัวเลขแบบเมตริกสำหรับสูตรที่เขียนด้วยหน่วยอเมริกัน ทั้งอุณหภูมิ ปริมาตร น้ำหนัก แรงดัน และความถ่วงจำเพาะ |

### Text the unit converter writes while you type (`docs/js/i18n.js`)

| English | ไทย (Thai) |
|---|---|
| {value} degrees Celsius | {value} องศาเซลเซียส |
| {value} degrees Fahrenheit | {value} องศาฟาเรนไฮต์ |
| {value} litres | {value} ลิตร |
| {value} US gallons | {value} แกลลอนสหรัฐ |
| {value} grams | {value} กรัม |
| {value} ounces | {value} ออนซ์ |
| {value} pounds | {value} ปอนด์ |
| {value} bar | {value} บาร์ |
| {value} psi | {value} ปอนด์ต่อตารางนิ้ว |
| Specific gravity {value} | ค่าความถ่วงจำเพาะ {value} |
| {value} degrees Plato | {value} องศาเพลโต |
| {figure}. | {figure} |
| {first}, or {second}. | {first} หรือ {second} |
| (celsius.not-number) | อุณหภูมิ (°C) ต้องเป็นตัวเลข เช่น 20 |
| (celsius.out-of-range) | อุณหภูมิ (°C) ต้องอยู่ระหว่าง {min} ถึง {max} |
| (fahrenheit.not-number) | อุณหภูมิ (°F) ต้องเป็นตัวเลข เช่น 68 |
| (fahrenheit.out-of-range) | อุณหภูมิ (°F) ต้องอยู่ระหว่าง {min} ถึง {max} |
| (litres.not-number) | ปริมาตร (ลิตร) ต้องเป็นตัวเลข เช่น 23 |
| (litres.out-of-range) | ปริมาตร (ลิตร) ต้องอยู่ระหว่าง {min} ถึง {max} |
| (usGallons.not-number) | ปริมาตร (แกลลอนสหรัฐ) ต้องเป็นตัวเลข เช่น 5.5 |
| (usGallons.out-of-range) | ปริมาตร (แกลลอนสหรัฐ) ต้องอยู่ระหว่าง {min} ถึง {max} |
| (grams.not-number) | น้ำหนัก (กรัม) ต้องเป็นตัวเลข เช่น 28 |
| (grams.out-of-range) | น้ำหนัก (กรัม) ต้องอยู่ระหว่าง {min} ถึง {max} |
| (ounces.not-number) | น้ำหนัก (ออนซ์) ต้องเป็นตัวเลข เช่น 1.5 |
| (ounces.out-of-range) | น้ำหนัก (ออนซ์) ต้องอยู่ระหว่าง {min} ถึง {max} |
| (pounds.not-number) | น้ำหนัก (ปอนด์) ต้องเป็นตัวเลข เช่น 10 |
| (pounds.out-of-range) | น้ำหนัก (ปอนด์) ต้องอยู่ระหว่าง {min} ถึง {max} |
| (bar.not-number) | แรงดัน (บาร์) ต้องเป็นตัวเลข เช่น 0.8 |
| (bar.out-of-range) | แรงดัน (บาร์) ต้องอยู่ระหว่าง {min} ถึง {max} |
| (psi.not-number) | แรงดัน (psi) ต้องเป็นตัวเลข เช่น 12 |
| (psi.out-of-range) | แรงดัน (psi) ต้องอยู่ระหว่าง {min} ถึง {max} |
| (sg.not-number) | ค่าความถ่วงจำเพาะต้องเป็นตัวเลข เช่น 1.050 |
| (sg.points) | เขียนค่าเป็น {gravity} ไม่ใช่ {points} |
| (sg.out-of-range) | ค่าความถ่วงจำเพาะต้องอยู่ระหว่าง {min} ถึง {max} |
| (plato.not-number) | องศาเพลโตต้องเป็นตัวเลข เช่น 12.5 |
| (plato.out-of-range) | องศาเพลโตต้องอยู่ระหว่าง {min} ถึง {max} |

## Added Mon 30 Nov (T35)

The brew day sheet (`docs/th/brew-day.html`), its card on the Tools page and new wording at the top of the Tools page. Draft Thai, for the same check as the rest of this list. The sheet's skip link, home link, menu and footer are the same as on the calculator page, so they aren't listed again. The sheet's script writes no words of its own, so nothing is new in `docs/js/i18n.js`.

*Updated Tue 1 Dec, after the first review:* every box now shows a short label above it, the notes box has a label you can see, and the line about what clears the sheet changed (closing the page, not leaving it). The rows below match the page as it is now.

**Choices worth a second look:**
- *Brew day sheet* is ใบบันทึกวันต้ม ("brew day record sheet"). The other tool names start with a verb (คำนวณ ABV, แปลงหน่วย); this one doesn't, because it isn't a calculator. OK, or is ใบเช็กลิสต์วันต้ม better?
- *Checklist* is เช็กลิสต์, as Thai homebrewers usually say it, and *log* is บันทึก. *Print it blank* is พิมพ์ออกมาเปล่าๆ. Natural?
- The brewing steps keep the words Thai homebrewers borrow from English: แมชอิน (mash in), แมชเอาต์ (mash out), สปาร์จ (sparge) and เวิร์ต (wort). *Mash* (the heading) is การแมช. A *rest* (a mash step) is ช่วงพัก, e.g. ช่วงพักที่ 1. Or do Bangkok homebrewers say เรสต์?
- *Strike water* is น้ำสำหรับแมชอิน, *stir out any dough balls* is คนให้มอลต์ไม่จับกันเป็นก้อน, and the *grain bag* (brew in a bag) is ถุงมอลต์. Clear?
- *Flame-out* is ตอนปิดไฟ ("when the heat goes off"). Does it read right for an electric kettle too?
- *Pitch the yeast* is ใส่ยีสต์, and *pitch temperature* is อุณหภูมิตอนใส่ยีสต์. The OG's *sample temperature* is อุณหภูมิตอนวัด, as on the ABV page (อุณหภูมิตอนวัด OG).
- *Hops and other additions* is ฮอปส์และวัตถุดิบอื่นที่ใส่ระหว่างต้ม, and each row is a รายการ ("item"). OK?
- Some words are read out by screen readers only. Next to a checkbox the page shows ช่วงพักที่ 1, ค่า OG or ยีสต์, and a screen reader also says เสร็จแล้ว, วัดแล้ว or ใส่แล้ว ("done", "taken", "pitched"), so those rows give both together, e.g. ช่วงพักที่ 1 เสร็จแล้ว. After each link a screen reader says เปิดในแท็บใหม่ ("opens in a new tab"). Do they sound natural read aloud?
- Each box in a row now has a short label above it, which also prints as a column head: อุณหภูมิ ("temp") and เวลา ("time") for the mash steps, รายการ ("item"), ปริมาณ ("amount") and เวลา for the additions, ค่า OG ที่วัดได้ ("OG reading") and ชื่อยีสต์ ("yeast name"). A screen reader reads the label with the row's name and the unit, e.g. อุณหภูมิช่วงพักที่ 1 เป็น °C, so in the table below the label is the start of each row. Is รายการ clear as the head over the hop names, or is ฮอปส์/วัตถุดิบ better?
- The notes box's label is the question it answers, อะไรที่ทำได้ดี และอะไรที่จะเปลี่ยนในครั้งหน้า; a screen reader says บันทึกเพิ่มเติม (the heading) before it.
- *Reloading or closing the page clears the sheet, so print it first* ends จึงควรพิมพ์ออกมาก่อน. พิมพ์ means both "type" and "print", so ออกมา makes it "print it out". Clear?
- The Tools page now starts with เครื่องมือ ("tools") instead of เครื่องคำนวณ ("calculators"), as the brew day sheet isn't a calculator. *The recipe* (the step the unit converter helps with) is ตอนอ่านสูตร ("when reading the recipe"). Natural?
- The lines with links are listed whole first, then in the parts the page splits them into.

### Brew day sheet (`docs/th/brew-day.html`)

| English | ไทย (Thai) |
|---|---|
| Brew day sheet · Floc Nation | ใบบันทึกวันต้ม · Floc Nation |
| A printable checklist and log for brew day: mash steps, boil and hop additions, OG, yeast and notes. | เช็กลิสต์และบันทึกสำหรับพิมพ์ไปใช้ในวันต้ม ทั้งขั้นตอนแมช การต้มและการใส่ฮอปส์ ค่า OG ยีสต์ และบันทึกเพิ่มเติม |
| Brew day sheet | ใบบันทึกวันต้ม |
| A checklist and log for brew day. Print it blank, or fill it in here first. | เช็กลิสต์และบันทึกสำหรับวันต้ม พิมพ์ออกมาเปล่าๆ หรือกรอกในหน้านี้ก่อนก็ได้ |
| Tick each step as you go, and fill in the figures you want to keep. Boxes you leave empty print as lines to write on. | ติ๊กแต่ละขั้นตอนเมื่อทำเสร็จ และกรอกตัวเลขที่อยากเก็บไว้ ช่องที่เว้นว่างไว้จะพิมพ์ออกมาเป็นเส้นให้เขียนเอง |
| Nothing you type is saved or sent. Reloading or closing the page clears the sheet, so print it first. Links to the other tools open in a new tab, so the sheet stays as it is. | สิ่งที่คุณพิมพ์จะไม่ถูกบันทึกหรือส่งไปที่ไหน ถ้าโหลดหน้าใหม่หรือปิดหน้านี้ ทุกอย่างในใบบันทึกจะหายไป จึงควรพิมพ์ออกมาก่อน ลิงก์ไปยังเครื่องมืออื่นจะเปิดในแท็บใหม่ ใบบันทึกนี้จึงอยู่ครบเหมือนเดิม |
| Following a recipe in US units? The unit converter gives the metric figures. | ถ้าทำตามสูตรที่ใช้หน่วยอเมริกัน ตัวแปลงหน่วย จะให้ตัวเลขแบบเมตริก |
| Following a recipe in US units? The (before the link) | ถ้าทำตามสูตรที่ใช้หน่วยอเมริกัน |
| unit converter, opens in a new tab (the link) | ตัวแปลงหน่วย เปิดในแท็บใหม่ |
| gives the metric figures. (after the link) | จะให้ตัวเลขแบบเมตริก |
| The batch | แบตช์นี้ |
| Recipe | สูตร |
| Brew date | วันที่ต้ม |
| Batch size in litres | ขนาดแบตช์ เป็นลิตร |
| L | ลิตร |
| Mash | การแมช |
| Mash in. Stir out any dough balls. | แมชอิน คนให้มอลต์ไม่จับกันเป็นก้อน |
| Rest 1 done | ช่วงพักที่ 1 เสร็จแล้ว |
| Temp for Rest 1, in °C | อุณหภูมิช่วงพักที่ 1 เป็น °C |
| Time for Rest 1, in minutes | เวลาช่วงพักที่ 1 เป็นนาที |
| min | นาที |
| Rest 2 done | ช่วงพักที่ 2 เสร็จแล้ว |
| Temp for Rest 2, in °C | อุณหภูมิช่วงพักที่ 2 เป็น °C |
| Time for Rest 2, in minutes | เวลาช่วงพักที่ 2 เป็นนาที |
| Rest 3 done | ช่วงพักที่ 3 เสร็จแล้ว |
| Temp for Rest 3, in °C | อุณหภูมิช่วงพักที่ 3 เป็น °C |
| Time for Rest 3, in minutes | เวลาช่วงพักที่ 3 เป็นนาที |
| Mash out done | แมชเอาต์ เสร็จแล้ว |
| Temp for Mash out, in °C | อุณหภูมิแมชเอาต์ เป็น °C |
| Time for Mash out, in minutes | เวลาแมชเอาต์ เป็นนาที |
| Boil | การต้ม |
| Boil length in minutes | เวลาต้ม เป็นนาที |
| Hops and other additions. The time is minutes left in the boil: 60 at the start of a 60-minute boil, 0 at flame-out. | ฮอปส์และวัตถุดิบอื่นที่ใส่ระหว่างต้ม เวลาคือจำนวนนาทีที่เหลือก่อนต้มเสร็จ เช่น ต้ม 60 นาที ของที่ใส่ตอนเริ่มต้มคือ 60 และตอนปิดไฟคือ 0 |
| Addition 1 added | ใส่รายการที่ 1 แล้ว |
| Addition 1: hop or other addition | รายการที่ 1 ฮอปส์หรือวัตถุดิบอื่น |
| Amount for Addition 1, in grams | ปริมาณรายการที่ 1 เป็นกรัม |
| g | กรัม |
| Time for Addition 1, in minutes left in the boil | เวลารายการที่ 1 เป็นนาทีที่เหลือก่อนต้มเสร็จ |
| Addition 2 added | ใส่รายการที่ 2 แล้ว |
| Addition 2: hop or other addition | รายการที่ 2 ฮอปส์หรือวัตถุดิบอื่น |
| Amount for Addition 2, in grams | ปริมาณรายการที่ 2 เป็นกรัม |
| Time for Addition 2, in minutes left in the boil | เวลารายการที่ 2 เป็นนาทีที่เหลือก่อนต้มเสร็จ |
| Addition 3 added | ใส่รายการที่ 3 แล้ว |
| Addition 3: hop or other addition | รายการที่ 3 ฮอปส์หรือวัตถุดิบอื่น |
| Amount for Addition 3, in grams | ปริมาณรายการที่ 3 เป็นกรัม |
| Time for Addition 3, in minutes left in the boil | เวลารายการที่ 3 เป็นนาทีที่เหลือก่อนต้มเสร็จ |
| Addition 4 added | ใส่รายการที่ 4 แล้ว |
| Addition 4: hop or other addition | รายการที่ 4 ฮอปส์หรือวัตถุดิบอื่น |
| Amount for Addition 4, in grams | ปริมาณรายการที่ 4 เป็นกรัม |
| Time for Addition 4, in minutes left in the boil | เวลารายการที่ 4 เป็นนาทีที่เหลือก่อนต้มเสร็จ |
| Addition 5 added | ใส่รายการที่ 5 แล้ว |
| Addition 5: hop or other addition | รายการที่ 5 ฮอปส์หรือวัตถุดิบอื่น |
| Amount for Addition 5, in grams | ปริมาณรายการที่ 5 เป็นกรัม |
| Time for Addition 5, in minutes left in the boil | เวลารายการที่ 5 เป็นนาทีที่เหลือก่อนต้มเสร็จ |
| While it boils, sanitise the fermenter and everything that touches the cooled wort. | ระหว่างรอต้ม ฆ่าเชื้อถังหมักและทุกอย่างที่จะโดนเวิร์ตหลังทำให้เย็นแล้ว |
| Into the fermenter | ลงถังหมัก |
| Chill the wort to pitch temperature. | ทำให้เวิร์ตเย็นลงถึงอุณหภูมิที่จะใส่ยีสต์ |
| OG taken | ค่า OG วัดแล้ว |
| OG reading, the starting gravity | ค่า OG ที่วัดได้ ค่าความถ่วงจำเพาะเริ่มต้น |
| Sample temperature in °C | อุณหภูมิตอนวัด เป็น °C |
| Write it like 1.050. Read warm, or with a refractometer? The ABV calculator corrects for temperature, and the refractometer calculator converts Brix. | เขียนแบบ 1.050 ถ้าวัดตอนยังอุ่น หรือวัดด้วยรีแฟรกโตมิเตอร์ เครื่องคำนวณ ABV ปรับค่าตามอุณหภูมิให้ได้ ส่วน เครื่องคำนวณรีแฟรกโตมิเตอร์ แปลงค่าบริกซ์ให้ |
| Write it like 1.050. Read warm, or with a refractometer? The (before the first link) | เขียนแบบ 1.050 ถ้าวัดตอนยังอุ่น หรือวัดด้วยรีแฟรกโตมิเตอร์ |
| ABV calculator, opens in a new tab (the first link) | เครื่องคำนวณ ABV เปิดในแท็บใหม่ |
| corrects for temperature, and the (between the links) | ปรับค่าตามอุณหภูมิให้ได้ ส่วน |
| refractometer calculator, opens in a new tab (the second link) | เครื่องคำนวณรีแฟรกโตมิเตอร์ เปิดในแท็บใหม่ |
| converts Brix. (after the second link) | แปลงค่าบริกซ์ให้ |
| Yeast pitched | ยีสต์ ใส่แล้ว |
| Yeast name | ชื่อยีสต์ |
| Pitch temperature in °C | อุณหภูมิตอนใส่ยีสต์ เป็น °C |
| Clean up. Rinse the kit before anything dries on. | เก็บล้าง ล้างอุปกรณ์ก่อนคราบจะแห้งติด |
| Notes | บันทึกเพิ่มเติม |
| Notes: What went well, and what to change next time | บันทึกเพิ่มเติม อะไรที่ทำได้ดี และอะไรที่จะเปลี่ยนในครั้งหน้า |
| Print the sheet | พิมพ์ใบบันทึก |

### Tools page, the new description and opening line (`docs/th/tools.html`)

They replace the T31 ones, which named only the calculators. The T31 table above shows them in their place on the page.

| English | ไทย (Thai) |
|---|---|
| Tools for home brewing: priming sugar, ABV, keg carbonation and refractometer calculators, a unit converter and a brew day sheet. | เครื่องมือสำหรับคนต้มเบียร์เอง ทั้งเครื่องคำนวณน้ำตาลไพรมิ่ง ABV แรงดันอัดแก๊สถังเคก ค่าจากรีแฟรกโตมิเตอร์ ตัวแปลงหน่วย และใบบันทึกวันต้ม |
| Tools for the recipe, brew day, fermentation, bottling and kegging. Pick the one for the step you're on. | เครื่องมือสำหรับตอนอ่านสูตร วันต้ม ช่วงหมัก ตอนบรรจุขวด และตอนใส่ถังเคก เลือกตัวที่ตรงกับขั้นตอนที่คุณทำอยู่ |

### Tools page, the brew day sheet's card (`docs/th/tools.html`)

The sheet's name and line are its page's own heading and opening line, listed above, so they need no new check.

| English | ไทย (Thai) |
|---|---|
| Brew day sheet | ใบบันทึกวันต้ม |
| A checklist and log for brew day. Print it blank, or fill it in here first. | เช็กลิสต์และบันทึกสำหรับวันต้ม พิมพ์ออกมาเปล่าๆ หรือกรอกในหน้านี้ก่อนก็ได้ |

### T42, Tue 1 Dec: the brew day sheet asks how you brew (`docs/th/brew-day.html`)

The sheet now starts with a choice of setup: brew in a bag, an all-in-one system, a three-vessel setup or extract. It shows that setup's steps before the boil, and the printout names the setup. Draft Thai, for the same check as the rest of this list. The script writes no words of its own (the printed setup name is the chosen button's label), so nothing is new in `docs/js/i18n.js`.

The setups' own steps take the place of two T35 steps, now gone from the page and from the table above: *Clean the kit and heat the strike water.* (ล้างอุปกรณ์ และอุ่นน้ำสำหรับแมชอิน) and *Sparge, or lift out the grain bag. Collect the wort for the boil.* (สปาร์จ หรือยกถุงมอลต์ออก แล้วเก็บเวิร์ตไว้ต้ม). The other T35 rows are unchanged.

**Worth a second look:**
- *How do you brew?* is คุณต้มเบียร์แบบไหน. On the printout, *Setup:* is วิธีต้ม: ("brewing method"), because the four choices mix kit and method. OK?
- Words kept in Latin letters, as Thai homebrewers usually write them: BIAB (after ต้มในถุงมอลต์), all-in-one, BrewZilla (a product name), malt pipe (the grain basket of an all-in-one), HLT (after หม้อน้ำร้อน, the hot liquor tank), batch and fly (the two ways to sparge), extract (after มอลต์สกัด) and specialty grain (after มอลต์พิเศษ). Would Thai words read better for any of them, such as ออลอินวัน?
- *Three-vessel setup* is ชุดต้มแบบสามหม้อ ("three-pot brewing set"). *Strike temperature* is อุณหภูมิแมชอิน, after T35's น้ำสำหรับแมชอิน for strike water.
- *Pre-boil* (a row name) is ก่อนต้ม, and *gravity* is ค่าความถ่วง, short for ค่าความถ่วงจำเพาะ. *Steep* (the extract heading) is การแช่มอลต์, like การแมช and การต้ม.
- *Recirculate until the wort runs clear* is เวียนเวิร์ตกลับจนไหลออกมาใส, and *off the heat, stir in the extract, so it can't scorch* is ยกลงจากไฟก่อนคนมอลต์สกัดลงไป จะได้ไม่ไหม้ติดก้นหม้อ. Natural?
- *The address* is ที่อยู่เว็บ, as for the calculator's settings link (T27).
- As in T35, each box's label is listed with the words a screen reader adds: น้ำทั้งหมดที่ใช้ เป็นลิตร shows only น้ำ above its box.
- The printed setup line uses the button's own words, so it is listed whole first, then in its two parts.

| English | ไทย (Thai) |
|---|---|
| Setup: Brew in a bag (the printed line) | วิธีต้ม: ต้มในถุงมอลต์ (BIAB) |
| Setup: (before the setup's name) | วิธีต้ม: |
| Brew in a bag | ต้มในถุงมอลต์ (BIAB) |
| How do you brew? | คุณต้มเบียร์แบบไหน |
| The steps below change to match. Your choice goes in the address, so a reload or a bookmark keeps it. | ขั้นตอนด้านล่างจะเปลี่ยนตามแบบที่เลือก แบบที่เลือกจะเก็บไว้ในที่อยู่เว็บ จึงยังอยู่เมื่อโหลดหน้าใหม่หรือเปิดจากบุ๊กมาร์ก |
| All-in-one system (BrewZilla and similar) | เครื่องต้มแบบ all-in-one (BrewZilla และรุ่นที่คล้ายกัน) |
| Three-vessel setup | ชุดต้มแบบสามหม้อ |
| Extract | ต้มด้วยมอลต์สกัด (extract) |
| Heat the full volume of water to strike temperature. | อุ่นน้ำทั้งหมดที่จะใช้ให้ถึงอุณหภูมิแมชอิน |
| Water in total, in litres | น้ำทั้งหมดที่ใช้ เป็นลิตร |
| Strike temp for the full volume, in °C | อุณหภูมิแมชอินของน้ำทั้งหมด เป็น °C |
| Put the bag in, mash in and stir out any dough balls. | ใส่ถุงมอลต์ลงหม้อ แมชอิน แล้วคนให้มอลต์ไม่จับกันเป็นก้อน |
| Fill with the mash water and heat it to strike temperature. | เติมน้ำสำหรับแมช แล้วอุ่นให้ถึงอุณหภูมิแมชอิน |
| Water for the mash, in litres | น้ำสำหรับแมช เป็นลิตร |
| Strike temp for the mash water, in °C | อุณหภูมิแมชอินของน้ำสำหรับแมช เป็น °C |
| Put the malt pipe in. Mash in, stir, then start the pump. | ใส่ malt pipe ลงในเครื่อง แมชอิน แล้วคนให้ทั่ว จากนั้นเปิดปั๊ม |
| Heat the strike and sparge water in the hot liquor tank. | อุ่นน้ำสำหรับแมชอินและน้ำสปาร์จในหม้อน้ำร้อน (HLT) |
| Water in the hot liquor tank, in litres | น้ำในหม้อน้ำร้อน เป็นลิตร |
| Strike temp from the hot liquor tank, in °C | อุณหภูมิแมชอินจากหม้อน้ำร้อน เป็น °C |
| Lift the bag and let it drain into the kettle. | ยกถุงมอลต์ขึ้น แล้วปล่อยให้เวิร์ตไหลลงหม้อจนหมด |
| Lift the malt pipe and sparge. | ยก malt pipe ขึ้น แล้วสปาร์จ |
| Sparge water for the malt pipe, in litres | น้ำสปาร์จสำหรับ malt pipe เป็นลิตร |
| Temp of the sparge water for the malt pipe, in °C | อุณหภูมิน้ำสปาร์จสำหรับ malt pipe เป็น °C |
| Recirculate until the wort runs clear. | เวียนเวิร์ตกลับจนไหลออกมาใส |
| Sparge into the kettle, batch or fly. | สปาร์จลงหม้อต้ม แบบ batch หรือ fly ก็ได้ |
| Sparge water for the mash tun, in litres | น้ำสปาร์จสำหรับถังแมช เป็นลิตร |
| Temp of the sparge water for the mash tun, in °C | อุณหภูมิน้ำสปาร์จสำหรับถังแมช เป็น °C |
| Pre-boil volume and gravity taken | ก่อนต้ม วัดปริมาตรและค่าความถ่วงแล้ว |
| Volume before the boil, in litres | ปริมาตรก่อนต้ม เป็นลิตร |
| Gravity before the boil | ค่าความถ่วงก่อนต้ม |
| Steep | การแช่มอลต์ |
| Heat the water and steep the specialty grain. | อุ่นน้ำ แล้วแช่มอลต์พิเศษ (specialty grain) |
| Temp for steeping the grain, in °C | อุณหภูมิตอนแช่มอลต์ เป็น °C |
| Time for steeping the grain, in minutes | เวลาที่แช่มอลต์ เป็นนาที |
| Lift out the grain bag and let it drain. | ยกถุงมอลต์ขึ้น แล้วปล่อยให้น้ำไหลลงหม้อจนหมด |
| Bring it to the boil. Take it off the heat and stir in the extract, so it can't scorch. | ต้มให้เดือด แล้วยกลงจากไฟก่อนคนมอลต์สกัดลงไป จะได้ไม่ไหม้ติดก้นหม้อ |
| Top up to the batch size with clean, cold water. Stir well before you take the OG. | เติมน้ำสะอาดเย็นๆ จนได้ขนาดแบตช์ คนให้ทั่วก่อนวัดค่า OG |
| Water added to top up, in litres | น้ำที่เติม เป็นลิตร |

## Added Tue 1 Dec (T37)

The unit converter (`docs/th/units.html`) has a minus button after the °C, °F and °P boxes. Phone number keypads, the iPhone's among them, have no minus key, so without it a brewer can't type -1 °C for lagering or -18 °C for a freezer. Draft Thai, for the same check as the rest of this list. The converter writes no new words while you type, so nothing is new in `docs/js/i18n.js`.

**Worth a second look:**
- The button shows only a minus sign (−). The words below are what a screen reader says for each button. *Minus sign* is เครื่องหมายลบ. Natural read aloud, or is ค่าติดลบ ("a figure below zero") clearer?
- While the figure in the box is below zero, a screen reader also says the button is pressed, in its own words. There are no Thai words for this on the page.

### Unit converter page, the minus buttons (`docs/th/units.html`)

| English | ไทย (Thai) |
|---|---|
| Minus sign for degrees Celsius | เครื่องหมายลบสำหรับองศาเซลเซียส |
| Minus sign for degrees Fahrenheit | เครื่องหมายลบสำหรับองศาฟาเรนไฮต์ |
| Minus sign for degrees Plato | เครื่องหมายลบสำหรับองศาเพลโต |
