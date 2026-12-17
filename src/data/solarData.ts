/*
  Raw solar files for every city, imported statically so the same data works
  in the app (Vite) and in the Cloudflare Worker (AI agent tools).
*/
import abbottabad from './solar/abbottabad.json'
import bahawalpur from './solar/bahawalpur.json'
import deraIsmailKhan from './solar/dera-ismail-khan.json'
import faisalabad from './solar/faisalabad.json'
import gujranwala from './solar/gujranwala.json'
import gujrat from './solar/gujrat.json'
import hyderabad from './solar/hyderabad.json'
import islamabad from './solar/islamabad.json'
import karachi from './solar/karachi.json'
import lahore from './solar/lahore.json'
import larkana from './solar/larkana.json'
import mardan from './solar/mardan.json'
import multan from './solar/multan.json'
import peshawar from './solar/peshawar.json'
import quetta from './solar/quetta.json'
import rahimYarKhan from './solar/rahim-yar-khan.json'
import rawalpindi from './solar/rawalpindi.json'
import sargodha from './solar/sargodha.json'
import sialkot from './solar/sialkot.json'
import sukkur from './solar/sukkur.json'

export const SOLAR_FILES: Record<string, unknown> = {
  'abbottabad': abbottabad,
  'bahawalpur': bahawalpur,
  'dera-ismail-khan': deraIsmailKhan,
  'faisalabad': faisalabad,
  'gujranwala': gujranwala,
  'gujrat': gujrat,
  'hyderabad': hyderabad,
  'islamabad': islamabad,
  'karachi': karachi,
  'lahore': lahore,
  'larkana': larkana,
  'mardan': mardan,
  'multan': multan,
  'peshawar': peshawar,
  'quetta': quetta,
  'rahim-yar-khan': rahimYarKhan,
  'rawalpindi': rawalpindi,
  'sargodha': sargodha,
  'sialkot': sialkot,
  'sukkur': sukkur,
}
