export default function VegMark({ veg }: { veg: boolean }) {
  return (
    <span
      title={veg ? "Veg" : "Non-veg"}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.75px] bg-white ${
        veg ? "border-emerald-600" : "border-rose-600"
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          veg ? "bg-emerald-600" : "bg-rose-600"
        }`}
      />
    </span>
  );
}
