import { cn } from "@/lib/utils";

export function SectionHeading({ eyebrow, title, description, align = "left", className, action }: { eyebrow?: string; title: string; description?: string; align?: "left" | "center"; className?: string; action?: React.ReactNode }) {
  return (
    <div className={cn("mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between", align === "center" && "items-center text-center md:flex-col md:items-center", className)}>
      <div className={cn("max-w-2xl space-y-3", align === "center" && "mx-auto")}>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2 className="font-serif text-3xl leading-[1.1] md:text-5xl">{title}</h2>
        {description ? <p className="text-muted-foreground md:text-lg">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
