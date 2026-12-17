/* custom.js قُسّم إلى ملفات صغيرة (2026-12-17):
   api.js, ui-settings.js, welcome.js, members.js, assistant.js, ui-polish.js, simulation.js
   هذا الملف باقٍ للتوافق مع نسخ الصفحة المخزنة مؤقتًا فقط. */
(function(){
  var files=['api.js','ui-settings.js','welcome.js','members.js','assistant.js','ui-polish.js','simulation.js'];
  files.forEach(function(f){document.write('<script src="'+f+'?v=1797517000"><\/script>');});
})();
