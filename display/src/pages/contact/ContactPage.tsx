// Contact page: standalone route that fits the whole contact section in the
// viewport without page scrolling.
import { ContactSection } from "../../components/contact/ContactSection";
import { Footer } from "../../components/footer/Footer";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";

export default function ContactPage() {
  return (
    <div className="flex h-viewport flex-col overflow-hidden bg-black font-cambria leading-normal">
      <HomeNavigation />

      <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
        <ContactSection />
      </main>

      <Footer />
    </div>
  );
}
