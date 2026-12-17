/* custom.js قُسّم إلى ملفات صغيرة (2026-12-17): هذا الملف باقٍ للتوافق مع النسخ المخزنة مؤقتًا فقط. */
(function(){
  var files=['api.js','ui-settings.js','welcome.js','members.js','assistant.js','ui-polish.js','simulation.js'];
  files.forEach(function(f){var s=document.createElement('script');s.src=f+'?v=1797517000';s.async=false;document.head.appendChild(s);});
})();
