/**
 * Electrician demo page: mobile-first, one self-contained HTML file,
 * English/Urdu toggle, tap-to-call and WhatsApp buttons.
 * Only the business name, city and phone are inserted; nothing else is invented
 * (no fake reviews, years of experience, licences or prices).
 */

/** Pakistan-friendly: 0300-1234567 / +92 300 1234567 / 3001234567 -> 923001234567 */
export function normalizePhone(raw: string): string {
  let d = (raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '92' + d.slice(1);
  else if (d.length === 10 && d.startsWith('3')) d = '92' + d;
  return d;
}

export const isValidPhone = (digits: string) => digits.length >= 11 && digits.length <= 15;

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export interface ElectricianDemoInput {
  businessName: string;
  city?: string;
  phone: string; // any local format
  whatsapp?: string; // defaults to phone
}

const TEMPLATE = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>{{NAME}} | Electrician{{CITY_TITLE}}</title>
<style>
:root{--bg:#0b1220;--card:#131d35;--line:#22304f;--ink:#eef2fb;--mut:#a3b3d2;--acc:#ffc928;--grn:#25d366}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font-family:system-ui,-apple-system,"Segoe UI","Noto Naskh Arabic",Tahoma,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6;padding-bottom:84px}
[dir=rtl] body{line-height:1.9}
.ribbon{background:var(--acc);color:#1a1400;text-align:center;font-size:12px;font-weight:700;padding:6px 10px}
header{position:sticky;top:0;z-index:5;background:rgba(11,18,32,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px}
.brand{font-weight:800;font-size:17px;display:flex;align-items:center;gap:8px;min-width:0}
.brand span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bolt{color:var(--acc);font-size:20px}
.lang{background:transparent;border:1px solid var(--line);color:var(--ink);border-radius:999px;padding:6px 14px;font-size:13px;cursor:pointer;flex-shrink:0}
.wrap{max-width:860px;margin:0 auto;padding:0 16px}
.hero{padding:44px 0 30px;text-align:center}
.hero h1{font-size:clamp(28px,7vw,44px);line-height:1.2;margin-bottom:12px}
.hero h1 em{font-style:normal;color:var(--acc)}
.hero p{color:var(--mut);max-width:520px;margin:0 auto 24px;font-size:16px}
.cta{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:14px 22px;border-radius:14px;font-weight:700;font-size:16px;text-decoration:none;min-width:150px}
.btn.call{background:var(--acc);color:#1a1400}
.btn.wa{background:var(--grn);color:#052e12}
h2{font-size:22px;margin:34px 0 14px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px}
.card .ic{font-size:26px;margin-bottom:6px}
.card h3{font-size:16px}
.steps{counter-reset:s;display:grid;gap:12px}
.step{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 16px 16px 58px;position:relative}
[dir=rtl] .step{padding:16px 58px 16px 16px}
.step:before{counter-increment:s;content:counter(s);position:absolute;left:16px;top:14px;width:30px;height:30px;border-radius:50%;background:var(--acc);color:#1a1400;font-weight:800;display:flex;align-items:center;justify-content:center}
[dir=rtl] .step:before{left:auto;right:16px}
.contact{text-align:center;margin:36px 0;padding:28px 16px}
.phone{display:block;font-size:clamp(26px,7vw,38px);font-weight:800;color:var(--acc);text-decoration:none;margin:8px 0 18px;direction:ltr}
footer{border-top:1px solid var(--line);color:var(--mut);text-align:center;font-size:12px;padding:18px 16px}
.float{position:fixed;bottom:16px;inset-inline-end:16px;background:var(--grn);color:#052e12;font-weight:800;text-decoration:none;border-radius:999px;padding:14px 20px;box-shadow:0 8px 24px rgba(0,0,0,.4);z-index:9}
</style>
</head>
<body>
<div class="ribbon" data-en="Sample demo made for {{NAME}}" data-ur="{{NAME}} کے لیے بنایا گیا نمونہ (ڈیمو)">Sample demo made for {{NAME}}</div>
<header>
  <div class="brand"><b class="bolt">&#9889;</b><span>{{NAME}}</span></div>
  <button class="lang" id="lang" type="button">اردو</button>
</header>

<main class="wrap">
  <section class="hero">
    <h1 data-en="Electrician{{CITY_IN_EN}}" data-ur="{{CITY_IN_UR}}الیکٹریشن">Electrician{{CITY_IN_EN}}</h1>
    <p data-en="Wiring, repairs and installations for homes and shops." data-ur="گھروں اور دکانوں کے لیے وائرنگ، مرمت اور انسٹالیشن۔">Wiring, repairs and installations for homes and shops.</p>
    <div class="cta">
      <a class="btn call" href="tel:{{TEL}}"><span>&#128222;</span><span data-en="Call now" data-ur="ابھی کال کریں">Call now</span></a>
      <a class="btn wa" href="https://wa.me/{{WA}}?text=Assalam%20o%20Alaikum"><span>&#128172;</span><span data-en="WhatsApp" data-ur="واٹس ایپ">WhatsApp</span></a>
    </div>
  </section>

  <h2 data-en="Our services" data-ur="ہماری خدمات">Our services</h2>
  <section class="grid">
    <div class="card"><div class="ic">&#127968;</div><h3 data-en="House wiring" data-ur="گھر کی وائرنگ">House wiring</h3></div>
    <div class="card"><div class="ic">&#128295;</div><h3 data-en="Fault finding &amp; repair" data-ur="خرابی کی نشاندہی اور مرمت">Fault finding &amp; repair</h3></div>
    <div class="card"><div class="ic">&#128161;</div><h3 data-en="Lights, fans &amp; switches" data-ur="لائٹس، پنکھے اور سوئچ">Lights, fans &amp; switches</h3></div>
    <div class="card"><div class="ic">&#9889;</div><h3 data-en="Breaker &amp; load check" data-ur="بریکر اور لوڈ چیک">Breaker &amp; load check</h3></div>
    <div class="card"><div class="ic">&#128267;</div><h3 data-en="UPS / inverter fitting" data-ur="یو پی ایس / انورٹر فٹنگ">UPS / inverter fitting</h3></div>
    <div class="card"><div class="ic">&#10052;&#65039;</div><h3 data-en="AC &amp; geyser wiring" data-ur="اے سی اور گیزر کی وائرنگ">AC &amp; geyser wiring</h3></div>
  </section>

  <h2 data-en="How it works" data-ur="کام کیسے ہوتا ہے">How it works</h2>
  <section class="steps">
    <div class="step" data-en="Call or message us about the problem." data-ur="مسئلے کے بارے میں ہمیں کال یا میسج کریں۔">Call or message us about the problem.</div>
    <div class="step" data-en="We visit, check and tell you the cost." data-ur="ہم آ کر چیک کرتے ہیں اور خرچ بتاتے ہیں۔">We visit, check and tell you the cost.</div>
    <div class="step" data-en="The work is done and tested before we leave." data-ur="کام مکمل کر کے ٹیسٹ کیا جاتا ہے۔">The work is done and tested before we leave.</div>
  </section>

  <section class="card contact" id="contact">
    <h2 style="margin-top:0" data-en="Get in touch" data-ur="رابطہ کریں">Get in touch</h2>
    <a class="phone" href="tel:{{TEL}}">{{PHONE}}</a>
    <div class="cta">
      <a class="btn call" href="tel:{{TEL}}"><span>&#128222;</span><span data-en="Call now" data-ur="ابھی کال کریں">Call now</span></a>
      <a class="btn wa" href="https://wa.me/{{WA}}?text=Assalam%20o%20Alaikum"><span>&#128172;</span><span data-en="WhatsApp" data-ur="واٹس ایپ">WhatsApp</span></a>
    </div>
  </section>
</main>

<footer><span data-en="&copy; {{NAME}} &middot; Sample demo" data-ur="{{NAME}} &middot; نمونہ (ڈیمو)">&copy; {{NAME}} &middot; Sample demo</span></footer>

<a class="float" href="https://wa.me/{{WA}}?text=Assalam%20o%20Alaikum">&#128172; WhatsApp</a>

<script>
(function(){
  var cur='en',btn=document.getElementById('lang');
  function set(l){
    cur=l;
    document.documentElement.lang=l;
    document.documentElement.dir=l==='ur'?'rtl':'ltr';
    var els=document.querySelectorAll('[data-en]');
    for(var i=0;i<els.length;i++){
      els[i].textContent=els[i].getAttribute('data-'+l);
    }
    btn.textContent=l==='ur'?'English':'اردو';
  }
  btn.addEventListener('click',function(){set(cur==='en'?'ur':'en')});
})();
</script>
</body>
</html>`;

export function renderElectricianDemo(input: ElectricianDemoInput): { html: string; error?: string } {
  const name = input.businessName.trim();
  if (!name) return { html: '', error: 'business_name is required' };

  const phoneDigits = normalizePhone(input.phone);
  if (!isValidPhone(phoneDigits)) {
    return { html: '', error: 'Phone number looks invalid. Use a format like 0300 1234567.' };
  }
  const waDigits = input.whatsapp ? normalizePhone(input.whatsapp) : phoneDigits;
  if (!isValidPhone(waDigits)) return { html: '', error: 'WhatsApp number looks invalid.' };

  const city = (input.city || '').trim();
  const fill: Record<string, string> = {
    NAME: esc(name),
    PHONE: esc(input.phone.trim()),
    TEL: `+${phoneDigits}`,
    WA: waDigits,
    CITY_TITLE: city ? ` ${esc(city)}` : '',
    CITY_IN_EN: city ? ` in ${esc(city)}` : '',
    CITY_IN_UR: city ? `${esc(city)} میں ` : '',
  };

  let html = TEMPLATE;
  for (const [k, v] of Object.entries(fill)) html = html.split(`{{${k}}}`).join(v);
  return { html };
}
