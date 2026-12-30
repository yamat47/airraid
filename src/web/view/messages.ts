import { defineMessages } from "../i18n/messages";

// The view page a player opens from a link: the screens around the published playbook.
export const viewMessages = defineMessages(
  {
    pdf: "PDF",
    notice: {
      goneHeading: "This link is not available",
      goneBody: "Ask your coach for the current link.",
      failedHeading: "The playbook could not be loaded",
      failedBody: "Check your connection and reload the page.",
      nothingPublished:
        "Nothing is published yet. The plays appear here once your coach publishes the playbook.",
    },
    gate: {
      heading: "This playbook has a password",
      body: "Your coach gave it out with the link. You enter it once in this browser.",
      password: "Password",
      open: "Open the playbook",
      rejection: {
        "wrong-password": "That password is not right. Try again.",
        "too-many-attempts": "Too many tries for now. Wait ten minutes, then try again.",
        gone: "This link is not available any more. Ask your coach for the current link.",
        failed: "The password could not be checked. Check your connection and try again.",
      },
    },
  },
  {
    pdf: "PDF",
    notice: {
      goneHeading: "このリンクは使えません",
      goneBody: "コーチに今のリンクを聞いてください。",
      failedHeading: "プレーブックを読み込めませんでした",
      failedBody: "通信の状態を確かめて、ページを読み込み直してください。",
      nothingPublished:
        "まだ公開されていません。コーチがプレーブックを公開すると、ここにプレーが表示されます。",
    },
    gate: {
      heading: "このプレーブックにはパスワードがあります",
      body: "コーチがリンクと一緒に伝えたパスワードです。このブラウザーでは一度入力すれば済みます。",
      password: "パスワード",
      open: "プレーブックを開く",
      rejection: {
        "wrong-password": "パスワードが違います。もう一度入力してください。",
        "too-many-attempts": "入力の回数が多すぎます。10 分待ってから、もう一度試してください。",
        gone: "このリンクはもう使えません。コーチに今のリンクを聞いてください。",
        failed:
          "パスワードを確かめられませんでした。通信の状態を確かめて、もう一度試してください。",
      },
    },
  },
);
