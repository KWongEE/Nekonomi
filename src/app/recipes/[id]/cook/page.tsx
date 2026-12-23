import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { cookies } from "next/headers";
import { loadCook } from "@/lib/cook";
import { getCatView } from "@/lib/cat";
import { TIME_ZONE_COOKIE, todayInTimeZone } from "@/app/cat/periods";
import { HomeLink } from "@/components/HomeLink";
import { CookingMode } from "./CookingMode";

// Cooking Mode (Issue #19). "Start cooking" opens it at the cooking step;
// "I made this" opens it at the review step with ?step=review.
export default async function CookPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const { id } = await params;
  const { step } = await searchParams;
  const data = await loadCook(session.user.id, id);
  if (!data) notFound();
  // The cat that eats the dish after confirming (Issue #25).
  const cat = await getCatView(session.user.id, todayInTimeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value));

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-8">
        <div>
          <div className="flex items-center gap-2">
            <HomeLink />
            <span className="text-slate-700">/</span>
            <Link href={`/recipes/${id}`} className="text-xs text-slate-500 transition hover:text-slate-300">
              Back to recipe
            </Link>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-50">{data.recipe.name}</h1>
        </div>

        <CookingMode
          // A fresh start whenever the step changes in the URL.
          key={step === "review" ? "review" : "cook"}
          recipeId={data.recipe.id}
          instructions={data.recipe.instructions}
          ingredients={data.ingredients}
          startAtReview={step === "review"}
          cat={{ name: cat.name, coat: cat.coat, shape: cat.shape }}
        />
      </div>
    </div>
  );
}
