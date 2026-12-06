// 📷 Foto de una unidad: public/unidades/<clave>.(jpg|png|webp), si no la de public/minis/, y si no un hueco provisional.
import Foto from './Foto';

const base = import.meta.env.BASE_URL;
export default function UnitPhoto({
  unit,
  name,
  className = 'h-16 w-16',
  round = true,
  hideMissing = false,
}: {
  unit: string;
  name?: string;
  className?: string;
  round?: boolean;
  hideMissing?: boolean;
}) {
  return <Foto dir="unidades" k={unit} name={name} className={`${className} text-[15px]`} round={round} icon={hideMissing} extra={[`${base}minis/${unit}.jpg`]} />;
}
