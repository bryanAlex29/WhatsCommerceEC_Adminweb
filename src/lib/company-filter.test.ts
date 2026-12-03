import {describe,expect,it} from 'vitest'
import {filterCompanies} from './company-filter'
import type {Company} from './platform-contracts'

const company:Company={representation:'FULL',id:'11111111-1111-4111-8111-111111111111',tradeName:'Ropa   María',legalName:'Compañía El Cóndor',ruc:'1234567890123',taxAddress:'Dirección',contactEmail:'contact@example.test',contactPhone:'+593999999999',status:'ACTIVE',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'}
describe('company search normalization',()=>{
 it('matches case and accents independently',()=>{expect(filterCompanies([company],'MARIA','all')).toEqual([company]);expect(filterCompanies([company],'compania condor','all')).toEqual([company])})
 it('ignores repeated leading and trailing spaces',()=>expect(filterCompanies([company],'  ROPA    maria  ','all')).toEqual([company]))
 it('matches RUC fragments and terms across name and RUC',()=>{expect(filterCompanies([company],'7890123','all')).toEqual([company]);expect(filterCompanies([company],'maria 12345','all')).toEqual([company])})
 it('keeps status filtering and returns no invented results',()=>{expect(filterCompanies([company],'maria','SUSPENDED')).toEqual([]);expect(filterCompanies([company],'unregistered','all')).toEqual([])})
 it('empty search restores loaded records without mutating them',()=>{const rows=[company];expect(filterCompanies(rows,'   ','all')).toEqual(rows);expect(rows).toEqual([company]);expect(filterCompanies([],'maria','all')).toEqual([])})
})
