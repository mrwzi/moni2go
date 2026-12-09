import type { Metadata } from "next";

import { CommunityBoard } from "../../components/community/CommunityBoard";

export const metadata: Metadata = { title: "Community" };

export default function CommunityPage() {
  return (
    <section className="section shell app-page community-page">
      <div className="app-page-heading">
        <p className="eyebrow">Community</p>
        <h1>Grow your money habits together.</h1>
        <p>
          A quiet little nudge to stay with your plan. Share only what you
          choose; your money stays yours.
        </p>
      </div>
      <CommunityBoard />
    </section>
  );
}
