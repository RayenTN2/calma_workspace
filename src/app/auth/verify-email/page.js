import VerifyEmailForm from "@/components/auth/VerifyEmailForm";
import Brand from "@/components/Brand";

export const metadata = {
  title: "Vérification de l’e-mail | Calma Workspace",
};

export default async function VerifyEmailPage({ searchParams }) {
  const params = await searchParams;
  const initialEmail = typeof params?.email === "string" ? params.email : "";

  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-[#f4f7f4] px-4 py-12 font-[system-ui,-apple-system,'Segoe_UI',Roboto,Arial,sans-serif] text-[#1f3128]">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Brand className="calmaBrandCentered" /></div>
        <section className="rounded-2xl border border-[#e4e9e5] bg-white p-6 shadow-[0_1px_2px_rgba(31,49,40,0.05),0_4px_14px_rgba(31,49,40,0.06)] sm:p-8">
          <div className="mb-6">
            <h1 className="mb-1 text-2xl font-bold tracking-tight">Vérifiez votre adresse e-mail</h1>
            <p className="text-sm leading-relaxed text-[#6b7a72]">
              Consultez le message envoyé lors de votre inscription et saisissez le code à six chiffres.
            </p>
          </div>
          <VerifyEmailForm initialEmail={initialEmail} />
        </section>
      </div>
    </main>
  );
}
