// Private inspection records. Keep binaries and report versions in the same
// owner/inspection Storage folder as the evidence, outside the Firestore form.
(function () {
  "use strict";

  function ownedFolder(id) {
    if (!firebaseUser || !firebaseApproved || !firebaseStorage || !id || /[\\/]/.test(id)) {
      throw new Error("Sign in and reopen this inspection to access its files.");
    }
    return firebaseStorage.ref().child("users/" + firebaseUser.uid + "/inspections/" + id);
  }

  function fileId() {
    return new Date().toISOString().replace(/[:.]/g, "-") + "-" + Math.floor(Math.random() * 1000000);
  }

  async function listFiles(folder) {
    var page = await folder.listAll();
    var files = page.items.slice();
    for (var child of page.prefixes) files = files.concat(await listFiles(child));
    return files;
  }

  // Firestore deliberately keeps writes pending offline. Let the inspector
  // recover from a stalled print/export without abandoning the queued save.
  async function confirmRecordSave(operation) {
    var timer;
    try {
      return await Promise.race([
        operation,
        new Promise(function (_, reject) {
          timer = setTimeout(function () {
            reject(new Error("Still waiting for online confirmation. Keep this page open and retry once saved."));
          }, 15000);
        })
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  // Called by the final report action. Archive the version being printed and
  // its checklist together. A later edit never rewrites an earlier snapshot.
  window.archiveReportSnapshot = async function (id, snapshot) {
    if (id !== currentInspectionId || !snapshot || !snapshot.html || recordTaskPending(id)) {
      throw new Error("Finish transfers and reopen the current report before printing.");
    }
    if (!canUseApp()) throw new Error("Please sign in before archiving a report.");
    saveCurrentInspection(false);
    var inspection = clonePlainObject(getInspectionById(id));
    var task = beginRecordTask(id);
    try {
      var job = inspectionSaves.get(id);
      if (job && !(await confirmRecordSave(flushInspectionJob(job)))) throw new Error("Retry the inspection save first.");
      verifyRecordTask(task);
      if (id !== currentInspectionId) throw new Error("Reopen the original report.");
      var body = JSON.stringify({ inspection: inspection, report: snapshot }, null, 2);
      var ref = ownedFolder(id).child("records/reports/" + fileId() + ".json");
      var upload = ref.put(new Blob([body], {type: "application/json"}), {
        contentType: "application/json", contentDisposition: "attachment"
      });
      var timer = setTimeout(function () {
        if (typeof upload.cancel === "function") upload.cancel();
      }, 60000);
      try {
        await upload;
      } finally {
        clearTimeout(timer);
      }
      verifyRecordTask(task);
      return ref.fullPath;
    } finally {
      endRecordTask(task);
    }
  };

  // ZIP store mode keeps original evidence bytes. Build the directory separately
  // so only one file needs to be read as a byte array for the CRC at a time.
  var crcTable = Uint32Array.from({length: 256}, function (_, n) {
    for (var i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });

  function createZip() {
    var parts = [], directory = [], offset = 0;
    return {
      add: async function (name, blob) {
        var path = new TextEncoder().encode(name);
        if (directory.length >= 65534 || path.length > 65535 ||
            offset + 30 + path.length + blob.size >= 0xffffffff) {
          throw new Error("Archive too large. Export each job separately or download individual files.");
        }
        var crc = -1;
        var bytes = new Uint8Array(await blob.arrayBuffer());
        for (var i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
        var local = new Uint8Array(30 + path.length);
        var v = new DataView(local.buffer);
        v.setUint32(0, 0x04034b50, true);
        v.setUint16(4, 20, true);
        v.setUint16(6, 0x800, true);
        v.setUint16(12, 33, true);
        v.setUint32(14, ~crc, true);
        v.setUint32(18, blob.size, true);
        v.setUint32(22, blob.size, true);
        v.setUint16(26, path.length, true);
        local.set(path, 30);
        parts.push(local, blob);
        var central = new Uint8Array(46 + path.length);
        v = new DataView(central.buffer);
        v.setUint32(0, 0x02014b50, true);
        v.setUint16(4, 20, true);
        central.set(local.subarray(4, 30), 6);
        v.setUint32(42, offset, true);
        central.set(path, 46);
        directory.push(central);
        offset += local.length + blob.size;
      },
      finish: function () {
        var end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true);
        end.setUint16(8, directory.length, true);
        end.setUint16(10, directory.length, true);
        end.setUint32(12, directory.reduce(function (n, entry) { return n + entry.length; }, 0), true);
        end.setUint32(16, offset, true);
        return new Blob(parts.concat(directory, end.buffer), {type: "application/zip"});
      }
    };
  }

  function asJson(data) {
    return new Blob([JSON.stringify(data, null, 2)], {type: "application/json"});
  }

  function offerDownload(blob, filename) {
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 60000);
  }

  function evidence(data) {
    var items = [];
    Object.values(data.photos || {}).forEach(function (photos) {
      items = items.concat(normalizePhotoArray(photos));
    });
    Object.keys(data).forEach(function (key) {
      if (!/Sections$/.test(key) || !Array.isArray(data[key])) return;
      data[key].forEach(function (section) { items = items.concat(normalizePhotoArray(section.photos)); });
    });
    return items;
  }

  // Keep the signed Storage URLs in the confidential JSON only. Offline views
  // contain no scripts or external requests, even when a photo was unavailable.
  function offlineReport(snapshot, paths) {
    var template = document.createElement("template");
    template.innerHTML = snapshot.report.html;
    var links = new Map();
    evidence(snapshot.inspection).forEach(function (photo) {
      if (photo.url && paths.has(photo.path)) links.set(photo.url, paths.get(photo.path));
      if (photo.thumbnailUrl && paths.has(photo.thumbnailPath)) links.set(photo.thumbnailUrl, paths.get(photo.thumbnailPath));
    });
    template.content.querySelectorAll("script,style,iframe,object,embed,base,meta,link,form,svg,math").forEach(function (el) {
      el.remove();
    });
    template.content.querySelectorAll("*").forEach(function (el) {
      var src = el.getAttribute("src");
      Array.from(el.attributes).forEach(function (attr) {
        if (!/^(class|id|alt|data-outcome|data-archived|colspan|rowspan|hidden)$/.test(attr.name)) el.removeAttribute(attr.name);
      });
      if (el.tagName === "IMG") {
        if (links.has(src)) el.setAttribute("src", links.get(src));
        else el.replaceWith(document.createTextNode("[Image unavailable offline]"));
      }
    });
    var policy = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' file:; base-uri 'none'; form-action 'none'";
    var html = '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
      policy + '"><title>Archived inspection guide</title><style>' + String(snapshot.report.styles).replace(/</g, "\\3c ") +
      '</style></head><body class="customer-report-v2">' + template.innerHTML + '</body></html>';
    return new Blob([html], { type: "text/html" });
  }

  async function addInspection(zip, task, data, folderName, missing) {
    var folder = ownedFolder(data.id);
    var prefix = folder.fullPath + "/";
    await zip.add(folderName + "/inspection.json", asJson(data));
    var refs = [];
    try {
      refs = await listFiles(folder);
    } catch (error) {
      missing.push({job: data.id, reason: "Could not list stored files. Retry while online."});
    }
    var files = refs.map(function (ref) { return {path: ref.fullPath, ref: ref}; });
    var stored = new Set(files.map(function (item) { return item.path; }));
    evidence(data).forEach(function (photo) {
      if (stored.has(photo.path)) return;
      if (photo.path && photo.path.startsWith(prefix)) {
        files.push({path: photo.path, ref: firebaseStorage.ref().child(photo.path)});
        stored.add(photo.path);
      } else if (!photo.path && /^data:image\/(jpeg|png|webp);/i.test(photo.url)) {
        files.push({path: "Embedded photo " + (files.length + 1), embedded: photo.url});
      } else {
        // Never pull another inspection's evidence into this archive.
        missing.push({job: data.id, path: photo.path || photo.name || "Legacy photo",
          reason: "Verify the original evidence link in inspection.json manually."});
      }
    });
    var index = [], snapshots = [], paths = new Map();
    for (var item of files) {
      verifyRecordTask(task);
      var path = item.embedded ? "photo." + item.embedded.split(";")[0].slice(11)
        : item.path.substring(prefix.length).split("/").pop();
      var name = "files/" + String(index.length + 1).padStart(4, "0") + "-" + safeStorageName(path);
      var entry = {path: item.path, file: name};
      index.push(entry);
      var content, url = "";
      try {
        url = item.embedded || await item.ref.getDownloadURL();
        var response = await fetch(url, {credentials: "omit", referrerPolicy: "no-referrer"});
        if (!response.ok) throw new Error("Download unsuccessful");
        content = await response.blob();
        if (!content.size) throw new Error("Empty file");
      } catch (error) {
        entry.file = null;
        if (!item.embedded && url) entry.manualDownload = url;
        missing.push({job: data.id, path: item.path, reason: "Download manually or retry while online."});
        continue;
      }
      await zip.add(folderName + "/" + name, content);
      paths.set(item.path, name);
      if (item.path.startsWith(prefix + "records/reports/")) snapshots.push(content);
    }
    for (var i = 0; i < snapshots.length; i++) {
      try {
        var snapshot = JSON.parse(await snapshots[i].text());
        await zip.add(folderName + "/guide-" + (i + 1) + ".html", offlineReport(snapshot, paths));
      } catch (error) {
        missing.push({job: data.id, reason: "Read the stored report JSON directly. Offline view unavailable."});
      }
    }
    await zip.add(folderName + "/file-index.json", asJson(index));
  }

  async function exportArchive(id, status) {
    if (recordTaskPending(id)) throw new Error("Wait for transfers to finish, then export.");
    var data = id ? [getInspectionById(id)] : getInspections();
    if (!data.length || !data[0]) throw new Error("No records available.");
    var tasks = [];
    try {
      data.forEach(function (inspection) { tasks.push(beginRecordTask(inspection.id)); });
      await confirmRecordSave(flushCurrentInspectionSave());
      var zip = createZip(), missing = [];
      for (var i = 0; i < tasks.length; i++) {
        var task = tasks[i];
        verifyRecordTask(task);
        var inspection = getInspectionById(task.id);
        if (!inspection || inspectionSaves.has(task.id)) {
          throw new Error("Could not confirm the latest save. Retry saving before export.");
        }
        status.textContent = "Collecting inspection " + (i + 1) + " of " + tasks.length + "…";
        await addInspection(zip, task, clonePlainObject(inspection), "inspection-" + (i + 1), missing);
      }
      await zip.add("manifest.json", asJson({
        exportedAt: new Date().toISOString(), inspections: tasks.length, missing: missing,
        note: "Confidential. Check inspection.json, stored report snapshots and file-index.json. Keep externally held records separately."
      }));
      verifyRecordTask(tasks[0]);
      var partial = missing.length > 0;
      var name = id ? safeStorageName(data[0].inspectionNumber || id) : "inspections";
      offerDownload(zip.finish(), name + (partial ? "-INCOMPLETE" : "") + "-records.zip");
      status.textContent = partial
        ? "Incomplete export. Check manifest.json for missing files, then retry or use the links in Records. Keep your original records."
        : "Download requested. Verify the saved ZIP, attached files and any external records before deleting anything.";
    } finally {
      tasks.forEach(endRecordTask);
    }
  }

  function addExportButton(container, id) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "sheet-secondary-btn";
    button.textContent = id ? "Download private archive" : "Download all private archives";
    var status = document.createElement("p");
    status.setAttribute("role", "status");
    var owner = firebaseUser && firebaseUser.uid;
    button.onclick = async function () {
      if (!firebaseUser || firebaseUser.uid !== owner) return;
      button.disabled = true;
      status.textContent = "Checking saved records…";
      try { await exportArchive(id, status); }
      catch (error) { status.textContent = error.message; }
      finally { button.disabled = false; }
    };
    container.append(button, status);
  }

  window.showRetentionOptions = function (id) {
    var sheet = qs(id ? "#deleteConfirmOverlay .delete-sheet" : "#accountDeleteOverlay .delete-sheet");
    if (!sheet) return;
    var panel = sheet.querySelector(".retention-check");
    if (!panel) {
      panel = document.createElement("div");
      panel.className = "retention-check";
      sheet.querySelector(".delete-sheet-actions").before(panel);
    }
    panel.replaceChildren();
    panel.dataset.record = id || "account";
    panel.dataset.owner = firebaseUser && firebaseUser.uid || "";
    var warning = document.createElement("p");
    warning.textContent = "Deletion includes archived files. Inspectors generally need inspection records for at least five years from inspection (Building Act 1975, s 246AD).";
    panel.appendChild(warning);
    addExportButton(panel, id);
    var label = document.createElement("label");
    label.innerHTML = '<input type="checkbox"> I have checked that all records I must retain are securely archived outside BarrierCheck.';
    panel.appendChild(label);
  };

  window.confirmInspectionRetention = function (id) {
    var panel = qs((id ? "#deleteConfirmOverlay" : "#accountDeleteOverlay") + " .retention-check");
    if (panel && firebaseUser && panel.dataset.owner === firebaseUser.uid &&
        panel.dataset.record === (id || "account") && panel.querySelector("input").checked) return true;
    alert("Confirm your external archive before deleting.");
    return false;
  };

  async function attachRecords(id, files, category, status) {
    var task = beginRecordTask(id);
    try {
      var folder = ownedFolder(id);
      for (var file of files) {
        verifyRecordTask(task);
        if (!file.size || !/\.(pdf|jpe?g|png|webp|mp4|webm|mov)$/i.test(file.name)) {
          throw new Error("Choose a non-empty PDF, JPEG, PNG, WebP, MP4, WebM or MOV.");
        }
        status.textContent = "Uploading " + file.name + "…";
        var ref = folder.child("records/" + safeStorageName(category) + "/" + fileId() + "-" + safeStorageName(file.name));
        await ref.put(file, {contentType: "application/octet-stream", contentDisposition: "attachment"});
        verifyRecordTask(task);
      }
      status.textContent = "Files stored with this inspection.";
    } finally {
      endRecordTask(task);
    }
  }

  window.showInspectionRecords = function (id) {
    flushCurrentInspectionSave();
    var data = getInspectionById(id);
    if (!data || deletingInspections.has(id)) return;
    var owner = firebaseUser.uid;
    var dialog = document.createElement("dialog");
    dialog.className = "settings-card inspection-records";
    dialog.setAttribute("aria-labelledby", "recordsHeading");
    dialog.innerHTML =
      '<button type="button" class="overlay-close" aria-label="Close records">×</button>' +
      '<h2 id="recordsHeading">Inspection records</h2><strong></strong>' +
      '<p>Private files stay out of customer reports. Include dated gate tests, approvals, certificates and notices. Keep a verified copy outside BarrierCheck.</p>' +
      '<label>File category<select><option>Gate testing</option><option>Certificate</option><option>Notice</option><option>Approval</option><option>Other evidence</option></select></label>' +
      '<label>Attach records<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov"></label>' +
      '<p role="status"></p><div class="record-export"></div><details><summary>Stored files</summary><div></div></details>';
    var summary = getBasicSummary(data);
    dialog.querySelector("strong").textContent = summary.number + " · " + summary.address;
    var status = dialog.querySelector("p[role]");
    var input = dialog.querySelector("input");
    var list = dialog.querySelector("details div");
    dialog.querySelector("button").onclick = function () { dialog.close(); };
    dialog.onclose = function () { dialog.remove(); };
    async function refreshList() {
      list.textContent = "Checking files…";
      try {
        var root = ownedFolder(id);
        var refs = await listFiles(root);
        if (!firebaseUser || owner !== firebaseUser.uid || !dialog.isConnected) return;
        list.textContent = refs.length ? "" : "No stored files.";
        refs.forEach(function (ref) {
          var button = document.createElement("button");
          button.type = "button";
          button.textContent = ref.fullPath.substring(root.fullPath.length + 1);
          button.onclick = async function () {
            try {
              var url = await ref.getDownloadURL();
              if (!firebaseUser || owner !== firebaseUser.uid) return;
              var a = document.createElement("a");
              a.href = url;
              a.rel = "noopener noreferrer";
              a.target = "_blank";
              a.click();
            } catch (error) { status.textContent = "File unavailable. Please retry."; }
          };
          list.appendChild(button);
        });
      } catch (error) { list.textContent = "Could not list files. Check your connection and retry."; }
    }
    input.onchange = async function () {
      if (!input.files.length || !firebaseUser || firebaseUser.uid !== owner) return;
      input.disabled = true;
      try {
        await attachRecords(id, Array.from(input.files), dialog.querySelector("select").value, status);
      } catch (error) { status.textContent = error.message; }
      finally {
        input.value = "";
        input.disabled = false;
        refreshList();
      }
    };
    addExportButton(dialog.querySelector(".record-export"), id);
    document.body.appendChild(dialog);
    dialog.showModal();
    refreshList();
  };

  document.addEventListener("DOMContentLoaded", function () {
    var status = document.createElement("div");
    status.id = "inspectionSyncStatus";
    status.setAttribute("role", "status");
    status.hidden = true;
    qs(".app-shell").appendChild(status);
    var style = document.createElement("style");
    style.textContent =
      "#inspectionSyncStatus{position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:3500;border-radius:16px;background:#123452;color:white;padding:8px 12px;font-size:.8rem;text-align:center;box-shadow:0 4px 14px #0002;width:max-content;max-width:80vw}" +
      "#inspectionSyncStatus{pointer-events:none}#inspectionSyncStatus button{pointer-events:auto;margin-left:10px}.delete-sheet{max-height:92vh;overflow:auto}" +
      ".inspection-records{margin:auto;color:var(--iron);overflow-wrap:anywhere}.inspection-records::backdrop{background:#03286a55}" +
      ".inspection-records h2{margin:0 42px 10px 0}.inspection-records p,.retention-check p{line-height:1.4;font-size:.92rem}" +
      ".inspection-records label,.inspection-records input,.inspection-records select{display:block;width:100%;margin:10px 0}" +
      ".inspection-records details button{display:block;text-align:left;color:var(--gate);border:none;background:transparent;padding:8px 0;overflow-wrap:anywhere;max-width:100%}" +
      "@media print{#inspectionSyncStatus,.inspection-records{display:none!important}}";
    document.head.appendChild(style);
  });
})();
