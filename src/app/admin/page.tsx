import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Not Found — StudyStation",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminPage() {
  notFound();
}
