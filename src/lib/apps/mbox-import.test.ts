import { test } from "node:test";
import assert from "node:assert/strict";
import { companyOf, confirmations, titleOf } from "./mbox-import";

test("the employer comes from the sender name, else its domain; job boards and webmail give nothing", () => {
  assert.equal(companyOf({ name: "Vermeg Recrutement", address: "no-reply@vermeg.com" }), "Vermeg");
  assert.equal(companyOf({ name: "", address: "jobs@careers.orange.com" }), "Orange");
  assert.equal(companyOf({ address: "rh@sofrecom.com.tn" }), "Sofrecom");
  assert.equal(companyOf({ address: "noreply@myworkday.com" }), "");
  assert.equal(companyOf({ address: "someone@gmail.com" }), "");
});

test("the role is read from common subjects in English and French", () => {
  assert.equal(titleOf("Your application for Data Analyst Intern"), "Data Analyst Intern");
  assert.equal(titleOf("Candidature au poste de Développeur Full Stack chez Sofrecom"), "Développeur Full Stack");
  assert.equal(titleOf("Thank you for applying to “Stage PFE DevOps”"), "Stage PFE DevOps");
  assert.equal(titleOf("Hello"), "");
});

test("only confirmations are kept, once per company and role, with the e-mail date", () => {
  const ack = { from: { name: "Vermeg Careers", address: "careers@vermeg.com" }, subject: "Your application for Java developer", date: "Mon, 2 Nov 2026 10:00:00 +0100", text: "We have received your application." };
  const msgs = [
    ack,
    { ...ack, date: "Mon, 2 Nov 2026 10:05:00 +0100" },
    { from: { name: "LinkedIn", address: "jobs-noreply@linkedin.com" }, subject: "Job alert: 30 new jobs", date: "Mon, 2 Nov 2026 10:00:00 +0100", text: "thank you for applying" },
    { from: { name: "Friend", address: "a@gmail.com" }, subject: "Lunch?", date: "Mon, 2 Nov 2026 10:00:00 +0100", text: "hi" },
  ];
  const r = confirmations(msgs);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].company, r[0].title, r[0].date], ["Vermeg", "Java developer", "2026-11-02T09:00:00.000Z"]);
});
