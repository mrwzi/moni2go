import type { Metadata } from "next";

import { CommunityBoard } from "../../components/community/CommunityBoard";

export const metadata: Metadata = { title: "Community" };

export default function CommunityPage() {
  return (
    <section className="section shell app-page community-page">
      <div className="app-page-heading">
        <p className="eyebrow">Community</p>
        <h1>Build better habits together.</h1>
        <p>
          Your app activity updates the board automatically. Only weekly habit
          counts are shared; your money details stay private.
        </p>
      </div>
      <CommunityBoard />
    </section>
  );
}
