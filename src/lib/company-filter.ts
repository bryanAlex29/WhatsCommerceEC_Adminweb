import type {Company} from './platform-contracts'

const normalize=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es').trim().replace(/\s+/gu,' ')
/** Searches loaded records only. Individual terms may match different approved company fields. */
export function filterCompanies(companies:Company[],query:string,status:string):Company[]{
 const terms=normalize(query).split(' ').filter(Boolean)
 return companies.filter(company=>{
  if(status!=='all'&&company.status!==status)return false
  const text=normalize(`${company.tradeName} ${company.legalName} ${company.ruc}`)
  return terms.every(term=>text.includes(term))
 })
}
