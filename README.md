# بطاقة كمال · Kamal Aboualwafaee

موقع شخصي ف ملف واحد. بلا سيرفر، بلا قاعدة بيانات، بلا مكتبات، بلا تتبع.
كيتقرا مباشرة فـ GitHub Pages، و كيتحمّل ف أقل من ثانية حتى ف شبكة ضعيفة.

## شنو كاين

```
index.html            الموقع كامل (HTML + CSS + JS داخله)
assets/og.png         الصورة اللي كتبان ملي كيتشارك الرابط (1200×630)
```

الصفحة ما كتدير حتى طلب خارجي: لا خطوط، لا صور، لا سكريبتات من مواقع أخرى.
الخطوط ديال النظام (SF Arabic فـ iPhone، Noto فـ Android) و الأيقونات SVG مرسومة ف الملف.

## فين كاين دابا

الموقع خدام و منشور: https://kamalaboualwafae.github.io/
الـrepository: `Kamalaboualwafae/kamalaboualwafae.github.io` (public)، و GitHub Pages كيبني من
branch `main` و المجلد `/ (root)`.

باش تبدل شي حاجة: بدّل الملف هنا و رفعو من جديد (Add file ← Upload files)، و تسنى دقيقة.

إلا بدلتي سمية الـrepository ولا ربطتي دومين خاص، بدّل العنوان فـ 4 مواضع فـ `<head>`:
`rel="canonical"`، `og:url`، `og:image`، `twitter:image`.

## كيفاش تبدل ولا تزيد حساب

فـ وسط الملف كاين قسم `الحسابات`. كل حساب سطر واحد:

```html
<li><a class="row" href="https://instagram.com/USERNAME" data-brand="instagram" data-fr="Instagram"><span class="num">07</span><span class="ic" aria-hidden="true"></span><span class="txt"><b>إنستغرام</b><i>@USERNAME</i></span><span class="go" aria-hidden="true"></span></a></li>
```

- `href`: الرابط
- `data-brand`: الأيقونة. من بين: `instagram facebook tiktok discord snapchat youtube x whatsapp telegram github email link`
- `data-fr`: الاسم بالفرنسية (كيبان ملي كيتبدل لغة الصفحة)
- `<b>`: الاسم بالعربية
- `<i>`: السطر الصغير تحت الاسم (الحساب ولا الدومين)
- `<span class="num">`: الرقم فـ الترتيب

باش تزيد حساب: كوبي سطر، لصقو قبل `</ol>`، و بدّل هاد الحوايج.
العدّاد اللي فوق (`6 حسابات`) كيتحسب بوحدو، ما خاصكش تبدلو.

## اللغة

العربية هي الأصل و الاتجاه RTL. المبدل فوق (FR) كيبدل الصفحة للفرنسية و LTR،
و كيتسنّى الاختيار فـ المتصفح. باش تبدل النصوص الفرنسية: `FR` فـ آخر الملف.
باش تبدل النصوص العربية: فـ HTML نفسو (هو الأصل).

## الخط: Abd ElRady Pro

- المصمم: AhmED ElqSas (Boutros International) — https://www.behance.net/gallery/144787553/Abd-ElRady-Pro-(Free)-Typeface-
- الترخيص حسب صفحة المصمم: «الخط العربي مجاني كلياً» / "The Arabic font is completely free".
  وصفته مكتبتان عربيتان بـ«مجاني للاستخدام الشخصي والتجاري» (arfonts.net، madfonts.com).
- الملف الأصلي تحمّل من: https://madfonts.com/abd-elrady-pro-typeface/
- ملاحظة مسجّلة: داخل ملف الخط نفسه مكتوب
  "Copyright (c) Boutros International, 2021. All rights reserved." و «Abd Elrady Pro is a trademark
  of Boutros International». ما كاينش ملف EULA مع الخط، و لا نص OFL. الاستعمال هنا موقع شخصي
  غير تجاري، و القرار ديال صاحب الموقع. إلا تحول الموقع لاستعمال تجاري كبير، خاص يتأكد من
  المصمم كتابياً.

الملفات المستعملة فـ `assets/fonts/` مقصوصة (subset) على الحروف اللي كيستعملها الموقع،
بصيغة woff2، و بقات فيها خصائص الربط العربي (init/medi/fina/isol/liga/rlig/ccmp).

## التوقيع و المفاتيح

ما كاين حتى شي مفتاح، لا توكن، لا ملف توقيع ف هاد المجلد. ما تحطش هنا حتى شي حاجة سرية.

## Posters

Poster images are fetched from TMDB by TMDB id at build time, resized to 224x336
WebP and committed under `assets/posters/`. Nothing is hotlinked; the page makes
no third-party requests.

This product uses the TMDB API but is not endorsed or certified by TMDB.
Years come from Wikidata, anime data from AniList, watch history from a Showly export.
