/* Khedma Fill: runs in the form's page when the popup asks. Fills empty text boxes, dropdowns and yes/no choices
   from your profile and the answers saved for the application. Never submits, never touches files, checkboxes,
   passwords, sensitive or self-identification questions (gender, disability, ID numbers...) or anything it
   cannot match with confidence. Filled fields get a blue outline, questions left to you a dashed amber one.
   The dropdown and yes/no handling follows the field rules of AutoInternship (MIT).
   Label lookup and the native value setter follow averatec0773/offeros (Apache-2.0). */
(function () {
  // Order matters: "Nom et prénom" is the full name before it is a first name.
  var RULES = [
    ["name", /full.?name|^\s*(your\s+)?name\s*\*?\s*$|nom complet|nom et pr[ée]nom|pr[ée]nom et nom/i],
    ["first", /first.?name|given.?name|pr[ée]nom/i],
    ["last", /last.?name|family.?name|surname|nom de famille|^\s*nom\s*\*?\s*$/i],
    ["email", /e-?mail|courriel/i],
    ["phone", /phone|t[ée]l[ée]phone|mobile|portable|\btel\b/i],
    ["linkedin", /linkedin/i],
    ["github", /github/i],
    ["portfolio", /portfolio|website|site (web|internet|personnel)|personal (site|url)/i],
    ["city", /^\s*(current\s+)?(city|location|ville|localisation)\b/i],
    ["school", /school|university|universit[ée]|[ée]cole|[ée]tablissement/i],
    ["letter", /cover.?letter|lettre de motivation/i],
  ];
  var AUTOCOMPLETE = { name: "name", "given-name": "first", "family-name": "last", email: "email", tel: "phone", "address-level2": "city" };

  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }

  /** The field a label means, or null. */
  function classify(label) {
    for (var i = 0; i < RULES.length; i++) if (RULES[i][1].test(label)) return RULES[i][0];
    return null;
  }

  /** The saved answer whose question is this label (same words, or one containing the other). */
  function answerFor(label, answers) {
    var l = norm(label);
    if (l.length < 12) return null;
    for (var i = 0; i < answers.length; i++) {
      var q = norm(answers[i].question);
      if (q.length >= 12 && (q === l || q.indexOf(l) >= 0 || l.indexOf(q) >= 0)) return answers[i].answer;
    }
    return null;
  }

  // Questions Khedma never answers for you, even when a saved answer looks close.
  var LEAVE = /\b(ssn|social security|passport|passeport|date of birth|birth ?date|date de naissance|iban|bank|rib|cin|card number|password|mot de passe|gender|sexe|genre|pronouns?|race|racial|ethnic\w*|veteran|disabilit\w*|handicap\w*|sexual orientation|lgbt\w*|religion|religi\w*|marital|situation familiale)\b/i;
  var YES = /^(yes|oui|y|true)$/, NO = /^(no|non|n|false)$/;
  var PLACEHOLDER = /^(select|choose|choisir|choisissez|selectionner|selectionnez|please|veuillez|-+)/;

  /** The option (a {text, value} pair) that an answer means, or null: yes/no in English or French, else the same
      words, else one containing the other (3+ letters). Placeholders such as "Select..." never match. */
  function optionFor(options, answer) {
    var a = norm(answer);
    if (!a) return null;
    var usable = options.filter(function (o) { return o.value !== "" && !PLACEHOLDER.test(norm(o.text)); });
    var want = YES.test(a) ? YES : NO.test(a) ? NO : null;
    if (want) {
      return usable.find(function (o) {
        var t = norm(o.text);
        return want.test(t) || (want === YES ? /^(yes|oui)\b/ : /^(no|non)( |$)/).test(t);
      }) || null;
    }
    return usable.find(function (o) { return norm(o.text) === a; }) ||
      usable.find(function (o) { var t = norm(o.text); return t.length >= 3 && a.length >= 3 && (t.indexOf(a) >= 0 || a.indexOf(t) >= 0); }) || null;
  }

  function labelOf(el) {
    var t = "";
    if (el.labels && el.labels.length) t = el.labels[0].innerText;
    if (!t && el.getAttribute("aria-labelledby")) {
      var ref = document.getElementById(el.getAttribute("aria-labelledby").split(" ")[0]);
      if (ref) t = ref.innerText;
    }
    return (t || el.getAttribute("aria-label") || el.placeholder || el.name || el.id || "").replace(/\s+/g, " ").trim();
  }

  /** React, Vue and plain forms all see the change: native setter, then input and change events. */
  function setValue(el, v) {
    var proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.style.outline = "2px solid #2f5a8a";
    el.style.outlineOffset = "1px";
  }

  function mark(el, done) {
    el.style.outline = done ? "2px solid #2f5a8a" : "2px dashed #d99a1c";
    el.style.outlineOffset = "1px";
  }

  /** The question a radio group answers: its fieldset legend, a labelled-by heading, or the text just above it. */
  function groupLabel(radio) {
    var box = radio.closest("fieldset, [role=radiogroup], [role=group]");
    if (box) {
      var lg = box.querySelector("legend");
      var ref = box.getAttribute("aria-labelledby") && document.getElementById(box.getAttribute("aria-labelledby").split(" ")[0]);
      var t = (lg && lg.innerText) || (ref && ref.innerText) || box.getAttribute("aria-label");
      if (t) return t.replace(/\s+/g, " ").trim();
    }
    var wrap = radio.closest("div, li, p");
    var q = wrap && wrap.parentElement && wrap.parentElement.querySelector("label, legend, p, span, h3, h4");
    return q ? q.innerText.replace(/\s+/g, " ").trim() : "";
  }

  function fill(data) {
    var filled = 0;
    var missed = [];
    var left = [];
    var answers = data.answers || [];
    var fields = document.querySelectorAll("input, textarea, select");
    var groups = {};
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      var type = (el.getAttribute("type") || "text").toLowerCase();
      if (el.disabled || el.offsetParent === null) continue;
      if (el.tagName === "INPUT" && type === "radio") {
        (groups[el.name || "radio" + i] = groups[el.name || "radio" + i] || []).push(el);
        continue;
      }
      if (el.tagName === "SELECT") {
        if (el.value !== "" && el.selectedIndex > 0) continue;
        var sl = labelOf(el);
        var sv = LEAVE.test(sl) ? null : answerFor(sl, answers);
        var opt = sv && optionFor(Array.prototype.map.call(el.options, function (o) { return { text: o.text, value: o.value }; }), sv);
        if (opt) {
          el.value = opt.value;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
          mark(el, true);
          filled++;
        } else if (el.required) {
          mark(el, false);
          missed.push(sl);
        }
        continue;
      }
      if (el.tagName === "INPUT" && ["text", "email", "tel", "url", "search", ""].indexOf(type) < 0) continue;
      if (el.readOnly || el.value.trim()) continue;
      var label = labelOf(el);
      if (LEAVE.test(label)) {
        mark(el, false);
        left.push(label);
        continue;
      }
      var auto = AUTOCOMPLETE[(el.getAttribute("autocomplete") || "").toLowerCase()];
      var key = classify(label) || auto;
      var value = key ? data[key] : null;
      if (!value) value = answerFor(label, answers);
      if (value) {
        setValue(el, value);
        filled++;
      } else if (el.tagName === "TEXTAREA" || el.required) {
        mark(el, false);
        missed.push(label);
      }
    }
    Object.keys(groups).forEach(function (name) {
      var radios = groups[name];
      if (radios.some(function (r) { return r.checked; })) return;
      var q = groupLabel(radios[0]);
      var a = q && !LEAVE.test(q) ? answerFor(q, answers) : null;
      var pick = a && optionFor(radios.map(function (r) { return { text: labelOf(r), value: r.value || "on", el: r }; }), a);
      if (pick) {
        var target = radios.find(function (r) { return labelOf(r) === pick.text; });
        target.click();
        mark(target, true);
        filled++;
      } else if (q && radios.some(function (r) { return r.required; })) {
        radios.forEach(function (r) { mark(r, false); });
        missed.push(q);
      }
    });
    return { filled: filled, missed: missed.slice(0, 12), left: left.slice(0, 12) };
  }

  globalThis.__khedmaFill = fill;
  // For the unit test (node): the pure parts.
  if (typeof module !== "undefined") module.exports = { classify: classify, answerFor: answerFor, norm: norm, optionFor: optionFor };
})();
