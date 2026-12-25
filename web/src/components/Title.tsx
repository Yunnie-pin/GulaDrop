export function Title({ children, large = false }: { children: string; large?: boolean }) {
  return (
    <h2
      className={`text-[40px] leading-[1.08] font-semibold tracking-tight text-balance ${large ? "md:text-[68px]" : "md:text-[52px]"}`}
    >
      {children}
    </h2>
  )
}
