// Job Finder's landing page. Until Job Finder is open to everyone, anyone without the private link goes to the "nearly ready" page.
fetch("/api/job-finder", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (j) { if (!j.on) location.replace("/job-finder.html"); }).catch(function () { location.replace("/job-finder.html"); });
