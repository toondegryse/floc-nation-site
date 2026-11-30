/**
 * Words the calculators show from code, in English (en) and Thai (th).
 *
 * Plain data and two small helpers: no DOM code and no imports. The page's
 * own HTML holds its fixed text (labels, hints, headings); this file holds
 * the text calculator.js, abv-page.js, keg-page.js, refractometer-page.js
 * and units-page.js write while the brewer types. The ABV calculator's words
 * are under `abv` (T28), the keg carbonation calculator's under `keg` (T32),
 * the refractometer calculator's under `refractometer` (T33) and the unit
 * converter's under `units` (T34); the shared prompts (promptFix,
 * promptCheck, the list words and errorFallback) serve every calculator. The
 * style guides live in styles.js.
 *
 * Templates use {name} slots, filled by fill(). Thai sentences don't end
 * with a full stop, so the Thai templates have none.
 *
 * Every Thai string here is listed next to its English one in THAI.md, for a
 * native speaker to check. Change both together.
 */

export const LANGS = Object.freeze(['en', 'th']);

export const TEXT = Object.freeze({
  en: Object.freeze({
    notes: Object.freeze({
      highPressure: 'Use bottles rated for high pressure.',
      noSugarNeeded: 'No sugar needed: the beer already holds this much CO2.',
    }),
    sugarNames: Object.freeze({ dextrose: 'Dextrose', table: 'Table sugar' }),
    sugarFallback: 'Sugar',
    fieldNames: Object.freeze({
      litres: 'beer volume',
      customBottleMl: 'bottle size',
      targetVols: 'target CO2',
      tempC: 'highest temperature',
    }),
    promptFill: 'Fill in the {fields} to see how much sugar to add.',
    promptFix: 'Fix the marked fields to see the result.',
    promptCheck: "The calculator can't work with these numbers. Check each field.",
    listSeparator: ', ',
    listLast: ' and ',
    batchLabel: '{sugar} for the whole batch',
    perBottleLabel: '{sugar} per {ml} ml bottle',
    residual: 'The beer already holds about {vols} volumes of CO2.',
    // Not shown: screen readers read it out a moment after typing stops.
    announceResult: '{batch} grams for the whole batch, {perBottle} grams per bottle.',
    customTargetHint: 'Type the CO2 level you want, in volumes.',
    targetHint: '{style}: usually {range}.',
    targetOutside: 'Your target is outside this range.',
    range: '{min} to {max} volumes',
    guideRangeLabel: 'Usual range',
    guideRangeLine: '{range}.',
    typicalLabel: 'Typical beers',
    typicalText: 'Most styles sit between {min} and {max} volumes. {high} goes up to {highMax}.',
    bottleOption: '{ml} ml',
    customBottleOption: 'Custom size',
    // Shown under Copy link once the link is copied, and read out by screen readers (T27).
    linkCopied: 'Link copied.',
    // English style names come from STYLE_PRESETS in priming.js.
    styleNames: null,
    // English error messages come from priming.js as they are. Its limits
    // are written the way the field takes them: 10000, not 10,000.
    errors: null,
    errorFallback: null,
    // The ABV calculator (docs/abv.html, T28).
    abv: Object.freeze({
      fieldNames: Object.freeze({ og: 'starting gravity', fg: 'final gravity' }),
      promptFill: 'Fill in the {fields} to see the ABV.',
      // Under the figures when a reading has a sample temperature. 4 decimals.
      corrected: 'Corrected for temperature: OG {og}, FG {fg}.',
      // {percent} is the bound from abv-page.js: 50 and 100.
      notes: Object.freeze({
        lowAttenuation: 'Attenuation is below {percent} %, low for most beers. Check your readings. If they are right, fermentation may not have finished.',
        highAttenuation: 'Attenuation is above {percent} %: the final gravity is below 1.000. Very dry beers can get there, but check your readings.',
      }),
      // Not shown: screen readers read it out a moment after typing stops.
      announceResult: '{abv} % ABV, {attenuation} % apparent attenuation.',
      // English error messages come from abv.js as they are.
      errors: null,
    }),
    // The keg carbonation calculator (docs/keg.html, T32). Its style menu
    // and target hint use the shared words above (styleNames, targetHint,
    // range, targetOutside, customTargetHint), as the priming calculator does.
    keg: Object.freeze({
      fieldNames: Object.freeze({ targetVols: 'target CO2', tempC: 'keg temperature' }),
      promptFill: 'Fill in the {fields} to see the regulator pressure.',
      // Instead of the figures when the formula gives 0 psi or less: beer
      // this cold takes up the target with the gauge at 0. It still needs
      // gas connected, so the line says to set the regulator low, not off.
      // No figure in it (PROJECT.md).
      noPressureNeeded: 'At this temperature the beer takes up this much CO2 even with no pressure on the gauge. Set the regulator as low as it goes. The beer ends up a little above the target.',
      // Just above the figures when the setting shown is above 2.00 bar
      // (HIGH_PRESSURE_BAR in keg-page.js), as it is for warm kegs.
      highPressure: 'Check that your keg, regulator and fittings are rated for this pressure. Chilling the keg brings the setting down a lot.',
      // Not shown: screen readers read it out a moment after typing stops.
      // The high-pressure note follows it once, when the note first shows.
      announceResult: 'Set the regulator to {bar} bar, or {psi} psi.',
      // English error messages come from keg.js as they are.
      errors: null,
    }),
    // The refractometer calculator (docs/refractometer.html, T33).
    refractometer: Object.freeze({
      // Only the original Brix must be filled in: the final Brix waits for
      // fermentation and the correction factor opens at 1.04.
      fieldNames: Object.freeze({ originalBrix: 'original Brix' }),
      promptFill: 'Fill in the {fields} to see the gravity.',
      // Not shown: screen readers read these out a moment after typing stops.
      // {og} and {fg} have 4 decimals, {abv} 2 and {attenuation} 1.
      announceOg: 'Starting gravity {og}.',
      announceResult: 'Starting gravity {og}, final gravity {fg}, {abv} % ABV, {attenuation} % apparent attenuation.',
      // English error messages come from refractometer.js as they are.
      errors: null,
    }),
    // The unit converter (docs/units.html, T34).
    units: Object.freeze({
      // Not shown: screen readers read these out a moment after typing
      // stops. One figure for each box the page filled in, with the decimals
      // the box shows: announceOne for a pair, announceTwo for the weight
      // boxes (grams, ounces and pounds).
      figures: Object.freeze({
        celsius: '{value} degrees Celsius',
        fahrenheit: '{value} degrees Fahrenheit',
        litres: '{value} litres',
        usGallons: '{value} US gallons',
        grams: '{value} grams',
        ounces: '{value} ounces',
        pounds: '{value} pounds',
        bar: '{value} bar',
        psi: '{value} psi',
        sg: 'Specific gravity {value}',
        plato: '{value} degrees Plato',
      }),
      announceOne: '{figure}.',
      announceTwo: '{first}, or {second}.',
      // English error messages come from units.js as they are.
      errors: null,
    }),
  }),

  th: Object.freeze({
    notes: Object.freeze({
      highPressure: 'ใช้ขวดที่ทนแรงดันสูง',
      noSugarNeeded: 'ไม่ต้องใส่น้ำตาล เบียร์มี CO2 ถึงระดับนี้อยู่แล้ว',
    }),
    sugarNames: Object.freeze({ dextrose: 'เดกซ์โทรส', table: 'น้ำตาลทราย' }),
    sugarFallback: 'น้ำตาล',
    fieldNames: Object.freeze({
      litres: 'ปริมาณเบียร์',
      customBottleMl: 'ขนาดขวด',
      targetVols: 'CO2 เป้าหมาย',
      tempC: 'อุณหภูมิสูงสุด',
    }),
    promptFill: 'กรอก{fields} เพื่อดูว่าต้องใส่น้ำตาลเท่าไร',
    promptFix: 'แก้ช่องที่ทำเครื่องหมายไว้ เพื่อดูผลลัพธ์',
    promptCheck: 'เครื่องคำนวณใช้ตัวเลขชุดนี้ไม่ได้ ลองตรวจดูแต่ละช่องอีกครั้ง',
    listSeparator: ' ',
    listLast: ' และ',
    batchLabel: '{sugar}สำหรับทั้งแบตช์',
    perBottleLabel: '{sugar}ต่อขวด {ml} มล.',
    residual: 'เบียร์มี CO2 อยู่แล้วประมาณ {vols} วอลุ่ม',
    announceResult: '{batch} กรัมสำหรับทั้งแบตช์ {perBottle} กรัมต่อขวด',
    customTargetHint: 'พิมพ์ระดับ CO2 ที่ต้องการ เป็นวอลุ่ม',
    targetHint: '{style}: ปกติ {range}',
    targetOutside: 'ค่าเป้าหมายของคุณอยู่นอกช่วงนี้',
    range: '{min} ถึง {max} วอลุ่ม',
    guideRangeLabel: 'ช่วงที่นิยม',
    guideRangeLine: '{range}',
    typicalLabel: 'เบียร์ทั่วไป',
    typicalText: 'เบียร์ส่วนใหญ่อยู่ระหว่าง {min} ถึง {max} วอลุ่ม {high}ขึ้นไปได้ถึง {highMax}',
    bottleOption: '{ml} มล.',
    customBottleOption: 'กำหนดขนาดเอง',
    linkCopied: 'คัดลอกลิงก์แล้ว',
    styleNames: Object.freeze({
      'british-ales': 'เอลสไตล์อังกฤษ',
      'stout-porter': 'สเตาต์และพอร์เตอร์',
      'american-ale-ipa': 'เอลอเมริกันและ IPA',
      'lager-pilsner': 'ลาเกอร์และพิลส์เนอร์',
      wheat: 'เบียร์ข้าวสาลี',
      custom: 'กำหนดเอง',
    }),
    // Keyed "<field>.<code>", from PrimingInputError (priming.js).
    // {min} and {max} are the field's limits from priming.js, written the
    // way the field takes them: 10000, not 10,000.
    errors: Object.freeze({
      'litres.empty': 'ใส่ปริมาณเบียร์เป็นลิตร',
      'litres.not-number': 'ปริมาณเบียร์ต้องเป็นตัวเลข',
      'litres.not-positive': 'ปริมาณเบียร์ต้องมากกว่า 0 ลิตร',
      'litres.over-limit': 'ปริมาณเบียร์ต้องไม่เกิน {max} ลิตร',
      'tempC.empty': 'ใส่อุณหภูมิสูงสุดที่เบียร์เคยขึ้นถึง',
      'tempC.not-number': 'อุณหภูมิต้องเป็นตัวเลข',
      'tempC.out-of-range': 'อุณหภูมิต้องอยู่ระหว่าง {min} ถึง {max} °C',
      'targetVols.empty': 'ใส่ระดับ CO2 ที่ต้องการ เป็นวอลุ่ม',
      'targetVols.not-number': 'CO2 เป้าหมายต้องเป็นตัวเลข',
      'targetVols.not-positive': 'CO2 เป้าหมายต้องมากกว่า 0 วอลุ่ม',
      'targetVols.over-limit': 'CO2 เป้าหมายต้องไม่เกิน {max} วอลุ่ม',
      'bottleMl.empty': 'ใส่ขนาดขวดเป็นมิลลิลิตร',
      'bottleMl.not-number': 'ขนาดขวดต้องเป็นตัวเลข',
      'bottleMl.not-positive': 'ขนาดขวดต้องมากกว่า 0 มล.',
      'bottleMl.over-limit': 'ขนาดขวดต้องไม่เกิน {max} มล.',
      'bottleMl.too-big': 'ขนาดขวดต้องไม่ใหญ่กว่าปริมาณเบียร์ทั้งหมด',
      'sugar.unknown': 'เลือกเดกซ์โทรสหรือน้ำตาลทราย',
    }),
    errorFallback: 'ค่านี้ใช้ไม่ได้ ลองตรวจดูอีกครั้ง',
    abv: Object.freeze({
      fieldNames: Object.freeze({ og: 'ค่า OG', fg: 'ค่า FG' }),
      promptFill: 'กรอก{fields} เพื่อดูค่า ABV',
      corrected: 'ค่าที่ปรับตามอุณหภูมิแล้ว: OG {og} FG {fg}',
      notes: Object.freeze({
        lowAttenuation: 'ค่าการย่อยน้ำตาลต่ำกว่า {percent} % ซึ่งต่ำสำหรับเบียร์ส่วนใหญ่ ลองตรวจค่าที่วัดอีกครั้ง ถ้าค่าถูกต้อง การหมักอาจยังไม่จบ',
        highAttenuation: 'ค่าการย่อยน้ำตาลเกิน {percent} % แปลว่าค่า FG ต่ำกว่า 1.000 เบียร์ที่แห้งมากเป็นแบบนี้ได้ แต่ลองตรวจค่าที่วัดอีกครั้ง',
      }),
      announceResult: 'แอลกอฮอล์ {abv} % ค่าการย่อยน้ำตาล {attenuation} %',
      // Keyed "<field>.<code>", from AbvInputError (abv.js), filled with the
      // error's values: {gravity} and {points}, {min} and {max}, or
      // {correctedOg}. "fg.above-og.corrected" is for an above-og error that
      // only the temperature correction brings about (it has correctedOg).
      errors: Object.freeze({
        'og.empty': 'ใส่ค่า OG เช่น 1.050',
        'og.not-number': 'ค่า OG ต้องเป็นตัวเลข เช่น 1.050',
        'og.points': 'เขียนค่าเป็น {gravity} ไม่ใช่ {points}',
        'og.out-of-range': 'ค่า OG ต้องมากกว่า {min} และไม่เกิน {max}',
        'og.corrected-too-low': 'หลังปรับตามอุณหภูมิแล้ว ค่า OG ต้องมากกว่า {min}',
        'fg.empty': 'ใส่ค่า FG เช่น 1.010',
        'fg.not-number': 'ค่า FG ต้องเป็นตัวเลข เช่น 1.010',
        'fg.points': 'เขียนค่าเป็น {gravity} ไม่ใช่ {points}',
        'fg.out-of-range': 'ค่า FG ต้องอยู่ระหว่าง {min} ถึง {max}',
        'fg.above-og': 'ค่า FG ต้องไม่สูงกว่าค่า OG',
        'fg.above-og.corrected': 'หลังปรับตามอุณหภูมิแล้ว ค่า FG สูงกว่าค่า OG ({correctedOg}) ลองตรวจค่าที่วัดและอุณหภูมิอีกครั้ง',
        'ogTempC.not-number': 'อุณหภูมิตอนวัด OG ต้องเป็นตัวเลข',
        'ogTempC.out-of-range': 'อุณหภูมิตอนวัด OG ต้องอยู่ระหว่าง {min} ถึง {max} °C',
        'fgTempC.not-number': 'อุณหภูมิตอนวัด FG ต้องเป็นตัวเลข',
        'fgTempC.out-of-range': 'อุณหภูมิตอนวัด FG ต้องอยู่ระหว่าง {min} ถึง {max} °C',
        'calibrationTempC.not-number': 'อุณหภูมิสอบเทียบต้องเป็นตัวเลข',
        'calibrationTempC.out-of-range': 'อุณหภูมิสอบเทียบต้องอยู่ระหว่าง {min} ถึง {max} °C',
      }),
    }),
    keg: Object.freeze({
      fieldNames: Object.freeze({ targetVols: 'ค่า CO2 เป้าหมาย', tempC: 'อุณหภูมิถังเคก' }),
      promptFill: 'กรอก{fields} เพื่อดูแรงดันที่ต้องตั้ง',
      noPressureNeeded: 'ที่อุณหภูมินี้ เบียร์จะรับ CO2 จนถึงระดับนี้ แม้ไม่มีแรงดันที่เกจเลย ตั้งตัวปรับแรงดันให้ต่ำที่สุดเท่าที่ตั้งได้ เบียร์จะได้ CO2 สูงกว่าค่าเป้าหมายเล็กน้อย',
      highPressure: 'ตรวจดูว่าถังเคก ตัวปรับแรงดัน และข้อต่อต่างๆ ทนแรงดันระดับนี้ได้ ถ้าแช่ถังเคกให้เย็นลง แรงดันที่ต้องตั้งจะลดลงมาก',
      announceResult: 'ตั้งตัวปรับแรงดันไว้ที่ {bar} บาร์ หรือ {psi} psi',
      // Keyed "<field>.<code>", from KegInputError (keg.js), filled with the
      // error's values: {min} and {max} for out-of-range.
      errors: Object.freeze({
        'targetVols.empty': 'ใส่ระดับ CO2 ที่ต้องการ เป็นวอลุ่ม',
        'targetVols.not-number': 'CO2 เป้าหมายต้องเป็นตัวเลข',
        'targetVols.out-of-range': 'CO2 เป้าหมายต้องอยู่ระหว่าง {min} ถึง {max} วอลุ่ม ซึ่งเป็นช่วงที่สูตรนี้ใช้ได้',
        'tempC.empty': 'ใส่อุณหภูมิถังเคก เป็น °C',
        'tempC.not-number': 'อุณหภูมิถังเคกต้องเป็นตัวเลข',
        'tempC.out-of-range': 'อุณหภูมิถังเคกต้องอยู่ระหว่าง {min} ถึง {max} °C',
      }),
    }),
    refractometer: Object.freeze({
      fieldNames: Object.freeze({ originalBrix: 'ค่าบริกซ์เริ่มต้น' }),
      promptFill: 'กรอก{fields} เพื่อดูค่าความถ่วงจำเพาะ',
      announceOg: 'ค่า OG {og}',
      announceResult: 'ค่า OG {og} ค่า FG {fg} แอลกอฮอล์ {abv} % ค่าการย่อยน้ำตาล {attenuation} %',
      // Keyed "<field>.<code>", from RefractometerInputError (refractometer.js),
      // filled with the error's values: {min} and {max} for out-of-range,
      // {min} for fg-too-low. Only the codes the page can meet are here: the
      // final Brix may be blank, and the correction factor is only checked
      // for being a number in its range.
      errors: Object.freeze({
        'originalBrix.empty': 'ใส่ค่าบริกซ์เริ่มต้น เช่น 12.5',
        'originalBrix.not-number': 'ค่าบริกซ์เริ่มต้นต้องเป็นตัวเลข เช่น 12.5',
        'originalBrix.gravity': 'ค่านี้ดูเหมือนค่าความถ่วงจำเพาะ ใส่ค่าบริกซ์แทน เช่น 12.5',
        'originalBrix.out-of-range': 'ค่าบริกซ์เริ่มต้นต้องมากกว่า {min} และไม่เกิน {max}',
        'finalBrix.not-number': 'ค่าบริกซ์สุดท้ายต้องเป็นตัวเลข เช่น 6.5',
        'finalBrix.gravity': 'ค่านี้ดูเหมือนค่าความถ่วงจำเพาะ ใส่ค่าบริกซ์แทน เช่น 12.5',
        'finalBrix.out-of-range': 'ค่าบริกซ์สุดท้ายต้องอยู่ระหว่าง {min} ถึง {max}',
        'finalBrix.above-original': 'ค่าบริกซ์สุดท้ายต้องไม่สูงกว่าค่าบริกซ์เริ่มต้น',
        'finalBrix.fg-too-low': 'ค่าที่วัดได้ทั้งสองค่าให้ค่า FG ต่ำกว่า {min} ลองตรวจค่าบริกซ์ทั้งสองอีกครั้ง',
        'finalBrix.fg-above-og': 'ค่าที่วัดได้ทั้งสองค่าให้ค่า FG สูงกว่าค่า OG ลองตรวจค่าบริกซ์ทั้งสองอีกครั้ง',
        'correctionFactor.not-number': 'ค่าปรับแก้เวิร์ตต้องเป็นตัวเลข เช่น 1.04',
        'correctionFactor.out-of-range': 'ค่าปรับแก้เวิร์ตต้องอยู่ระหว่าง {min} ถึง {max}',
      }),
    }),
    units: Object.freeze({
      // psi is said in words (pounds per square inch), as on the page's label.
      figures: Object.freeze({
        celsius: '{value} องศาเซลเซียส',
        fahrenheit: '{value} องศาฟาเรนไฮต์',
        litres: '{value} ลิตร',
        usGallons: '{value} แกลลอนสหรัฐ',
        grams: '{value} กรัม',
        ounces: '{value} ออนซ์',
        pounds: '{value} ปอนด์',
        bar: '{value} บาร์',
        psi: '{value} ปอนด์ต่อตารางนิ้ว',
        sg: 'ค่าความถ่วงจำเพาะ {value}',
        plato: '{value} องศาเพลโต',
      }),
      announceOne: '{figure}',
      announceTwo: '{first} หรือ {second}',
      // Keyed "<unit>.<code>", from UnitInputError (units.js), filled with
      // the error's values: {min} and {max} for out-of-range, {gravity} and
      // {points} for points. A blank box is not an error on the page, so
      // there are no 'empty' messages.
      errors: Object.freeze({
        'celsius.not-number': 'อุณหภูมิ (°C) ต้องเป็นตัวเลข เช่น 20',
        'celsius.out-of-range': 'อุณหภูมิ (°C) ต้องอยู่ระหว่าง {min} ถึง {max}',
        'fahrenheit.not-number': 'อุณหภูมิ (°F) ต้องเป็นตัวเลข เช่น 68',
        'fahrenheit.out-of-range': 'อุณหภูมิ (°F) ต้องอยู่ระหว่าง {min} ถึง {max}',
        'litres.not-number': 'ปริมาตร (ลิตร) ต้องเป็นตัวเลข เช่น 23',
        'litres.out-of-range': 'ปริมาตร (ลิตร) ต้องอยู่ระหว่าง {min} ถึง {max}',
        'usGallons.not-number': 'ปริมาตร (แกลลอนสหรัฐ) ต้องเป็นตัวเลข เช่น 5.5',
        'usGallons.out-of-range': 'ปริมาตร (แกลลอนสหรัฐ) ต้องอยู่ระหว่าง {min} ถึง {max}',
        'grams.not-number': 'น้ำหนัก (กรัม) ต้องเป็นตัวเลข เช่น 28',
        'grams.out-of-range': 'น้ำหนัก (กรัม) ต้องอยู่ระหว่าง {min} ถึง {max}',
        'ounces.not-number': 'น้ำหนัก (ออนซ์) ต้องเป็นตัวเลข เช่น 1.5',
        'ounces.out-of-range': 'น้ำหนัก (ออนซ์) ต้องอยู่ระหว่าง {min} ถึง {max}',
        'pounds.not-number': 'น้ำหนัก (ปอนด์) ต้องเป็นตัวเลข เช่น 10',
        'pounds.out-of-range': 'น้ำหนัก (ปอนด์) ต้องอยู่ระหว่าง {min} ถึง {max}',
        'bar.not-number': 'แรงดัน (บาร์) ต้องเป็นตัวเลข เช่น 0.8',
        'bar.out-of-range': 'แรงดัน (บาร์) ต้องอยู่ระหว่าง {min} ถึง {max}',
        'psi.not-number': 'แรงดัน (psi) ต้องเป็นตัวเลข เช่น 12',
        'psi.out-of-range': 'แรงดัน (psi) ต้องอยู่ระหว่าง {min} ถึง {max}',
        'sg.not-number': 'ค่าความถ่วงจำเพาะต้องเป็นตัวเลข เช่น 1.050',
        'sg.points': 'เขียนค่าเป็น {gravity} ไม่ใช่ {points}',
        'sg.out-of-range': 'ค่าความถ่วงจำเพาะต้องอยู่ระหว่าง {min} ถึง {max}',
        'plato.not-number': 'องศาเพลโตต้องเป็นตัวเลข เช่น 12.5',
        'plato.out-of-range': 'องศาเพลโตต้องอยู่ระหว่าง {min} ถึง {max}',
      }),
    }),
  }),
});

/**
 * The language of a page, from the lang attribute on its <html> element.
 * @param {Document} [doc]
 * @returns {'en'|'th'} 'th' for lang="th" or "th-…", otherwise 'en'.
 */
export function langOf(doc) {
  const lang = doc?.documentElement?.getAttribute?.('lang') ?? '';
  return /^th(-|$)/i.test(lang) ? 'th' : 'en';
}

/**
 * The words for a language. Anything that isn't 'th' gets English.
 * @param {string} lang
 */
export function textFor(lang) {
  return lang === 'th' ? TEXT.th : TEXT.en;
}

/**
 * Fills the {name} slots of a template. Slots without a value stay as they are.
 * @param {string} template
 * @param {Object<string, string|number>} [values]
 * @returns {string}
 */
export function fill(template, values = {}) {
  return template.replace(/\{(\w+)\}/g, (slot, name) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : slot,
  );
}
