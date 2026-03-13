interface Props {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

export default function NumberInput({ value, min, max, onChange }: Props) {
  return (
    <input
      type="number"
      className="w-[72px] bg-bg border border-border rounded-md text-text px-2 py-[0.3rem] text-sm text-right outline-none focus:border-accent [appearance:textfield] [&::-webkit-inner-spin-button]:opacity-40 [&::-webkit-outer-spin-button]:opacity-40"
      value={value}
      min={min}
      max={max}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (v >= min && v <= max) onChange(v);
      }}
    />
  );
}
