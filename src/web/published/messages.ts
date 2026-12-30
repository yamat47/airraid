import { defineMessages } from "../i18n/messages";

const enDate = new Intl.DateTimeFormat("en", { dateStyle: "long" });
const jaDate = new Intl.DateTimeFormat("ja", { dateStyle: "long" });

// The published playbook: the overview, one play, and the print layout. Both entries render them,
// so these reach every player's phone.
export const publishedMessages = defineMessages(
  {
    playCount: (count: number) => (count === 1 ? "1 play" : `${count} plays`),
    publishedSummary: (count: number, publishedAt: number) =>
      `${count === 1 ? "1 play" : `${count} plays`}, published ${enDate.format(publishedAt)}`,
    diagramOf: (title: string) => `Diagram of ${title}`,
    overview: {
      filterLegend: "Show the plays tagged",
      showAll: (count: number) => `Show all ${count}`,
      noPlays: "This playbook has no plays yet.",
      noPlayWithTags: "No play carries every one of these tags.",
    },
    play: {
      barLabel: "Playbook",
      allPlays: "All plays",
      position: (index: number, total: number) => `${index} of ${total}`,
      noNotes: "No notes for this play.",
      navLabel: "Previous and next play",
      previous: "Previous",
      next: "Next",
    },
    print: {
      back: "Back to the playbook",
      loading: (settled: number, total: number) => `Loading ${settled} of ${total} diagrams`,
      print: "Print / Save as PDF",
      cover: "Cover",
    },
  },
  {
    playCount: (count) => `${count} プレー`,
    publishedSummary: (count, publishedAt) => `${count} プレー、${jaDate.format(publishedAt)} 公開`,
    diagramOf: (title) => `${title} の図`,
    overview: {
      filterLegend: "タグでプレーを絞り込む",
      showAll: (count) => `全 ${count} プレーを表示`,
      noPlays: "このプレーブックにはまだプレーがありません。",
      noPlayWithTags: "選んだタグをすべて持つプレーはありません。",
    },
    play: {
      barLabel: "プレーブック",
      allPlays: "プレー一覧",
      position: (index, total) => `${index} / ${total}`,
      noNotes: "このプレーにメモはありません。",
      navLabel: "前後のプレー",
      previous: "前へ",
      next: "次へ",
    },
    print: {
      back: "プレーブックに戻る",
      loading: (settled, total) => `図を読み込んでいます（${settled} / ${total}）`,
      print: "印刷 / PDF で保存",
      cover: "表紙",
    },
  },
);
