// 休日出勤届のフォーム: 申請の状況に合わせて入力できる項目を切り替え、代休の日付について知らせる。
// 代休が休日出勤日より後かどうかは、ビジネス ルール「代休の日付の確認」で確かめる。
var ShibuyaForm = window.ShibuyaForm || {};
window.ShibuyaForm = ShibuyaForm;

(function () {
  "use strict";
  const DRAFT = 100000000; // 下書き
  const APPLIED = 100000001; // 申請中
  const APPROVED = 100000002; // 承認
  const REJECTED = 100000003; // 却下
  const RETURNED = 100000004; // 差し戻し
  const CANCELED = 100000005; // 取り消し
  // 今の状況から、フォームで選べる状況（ほかの状況は、フローが書き込む）
  const NEXT = { [DRAFT]: [APPLIED], [RETURNED]: [APPLIED, CANCELED], [APPLIED]: [CANCELED], [APPROVED]: [CANCELED], [REJECTED]: [], [CANCELED]: [DRAFT] };
  const LEGACY = [DRAFT, APPLIED, APPROVED, REJECTED]; // 1.0.0.0 で登録した、状況が空の届
  const APPROVERS = ["ya_approver1", "ya_approver2", "ya_approver3"];
  const APPROVED_ON = ["ya_approvedon1", "ya_approvedon2", "ya_approvedon3"];
  const INPUTS = ["ya_targetdate", "ya_targetdatetype", "ya_reason", "ya_place", "ya_compensatoryleave", "ya_compensatoryleavetype", ...APPROVERS];
  const NOTICE = "ya_leave";

  const value = (form, name) => {
    const attribute = form.getAttribute(name);
    return attribute ? attribute.getValue() : null;
  };
  const enable = (form, name, enabled) => {
    const control = form.getControl(name);
    if (control) {
      control.setDisabled(!enabled);
    }
  };
  const editable = (progress) => progress === DRAFT || progress === RETURNED;

  function checkLeave(form) {
    form.ui.clearFormNotification(NOTICE);
    const progress = value(form, "ya_progress");
    const leave = value(form, "ya_compensatoryleave");
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (!leave || leave >= today || value(form, "ya_leavetaken")) {
      return;
    }
    if (editable(progress)) {
      form.ui.setFormNotification("代休に過去の日付が入力されています。日付を確認してください。", "WARNING", NOTICE);
    } else if (progress === APPROVED) {
      form.ui.setFormNotification("代休の予定日を過ぎています。取得した場合は、[代休を取得した] を [はい] に変更してください。", "WARNING", NOTICE);
    }
  }

  // 申請するときは、承認者が 1 人以上必要
  function checkApprovers(form) {
    const missing = value(form, "ya_progress") === APPLIED && APPROVERS.every((name) => !value(form, name));
    const attribute = form.getAttribute("ya_approver1");
    if (attribute) {
      attribute.setRequiredLevel(missing ? "required" : "none");
    }
  }

  function onChangeProgress(form) {
    // 取り消した届を下書きに戻すときは、前の承認日を消す（承認日があると、入力欄がロックされる）
    if (value(form, "ya_progress") === DRAFT) {
      APPROVED_ON.forEach((name) => {
        const attribute = form.getAttribute(name);
        if (attribute && attribute.getValue()) {
          attribute.setSubmitMode("always");
          attribute.setValue(null);
        }
      });
    }
    checkApprovers(form);
    checkLeave(form);
  }

  function refresh(form) {
    const attribute = form.getAttribute("ya_progress");
    const control = form.getControl("ya_progress");
    if (!attribute || !control) {
      return;
    }
    const saved = attribute.getValue();
    const next = saved === null ? LEGACY : NEXT[saved] || [];
    const options = attribute.getOptions();
    control.clearOptions();
    options.filter((o) => o.value === saved || next.includes(o.value)).forEach((o) => control.addOption(o));
    control.setDisabled(next.length === 0);
    if (saved !== null) {
      INPUTS.forEach((name) => enable(form, name, editable(saved)));
    }
    enable(form, "ya_leavetaken", saved === null || saved === APPROVED);
    checkApprovers(form);
    checkLeave(form);
  }

  ShibuyaForm.onLoad = function (context) {
    const form = context.getFormContext();
    const onChange = (name, handler) => {
      const attribute = form.getAttribute(name);
      if (attribute) {
        attribute.addOnChange(() => handler(form));
      }
    };
    onChange("ya_progress", onChangeProgress);
    onChange("ya_compensatoryleave", checkLeave);
    onChange("ya_leavetaken", checkLeave);
    APPROVERS.forEach((name) => onChange(name, checkApprovers));
    form.data.entity.addOnPostSave(() => refresh(form));
    refresh(form);
  };
})();
