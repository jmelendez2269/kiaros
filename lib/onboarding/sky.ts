import {computeNatalChart, type BirthData} from '@/lib/ephemeris'

export function moonChangesSign(birth: BirthData) {
  const signAt = (time:string) => computeNatalChart({...birth, timeUnknown:false, time}).moon.sign
  return birth.timeUnknown && signAt('00:00') !== signAt('23:59')
}
