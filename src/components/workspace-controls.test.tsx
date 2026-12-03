import {fireEvent,render,screen,within} from '@testing-library/react'
import {describe,expect,it,vi} from 'vitest'
import {CompanyListFilters,CompanyOverview,CompanyStatus,WorkspacePanel} from './workspace-controls'
import type {Company} from '../lib/platform-contracts'

const base:Company={representation:'FULL',id:'11111111-1111-4111-8111-111111111111',tradeName:'Empresa sintética',legalName:'Razón sintética',ruc:'1234567890123',taxAddress:'Dirección sintética',contactEmail:'contact@example.test',contactPhone:'+593999999999',status:'ACTIVE',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'}
describe('controles de referencia, sin métricas globales ni funciones simuladas',()=>{
 it('overview marks unloaded counts as unavailable and labels partial data explicitly',()=>{
  const view=render(<CompanyOverview companies={[]} loaded={false} more={false}/>);expect(screen.getAllByText('—')).toHaveLength(4);expect(screen.queryByText('0')).not.toBeInTheDocument()
  view.rerender(<CompanyOverview companies={[base,{...base,id:'22222222-2222-4222-8222-222222222222',status:'SUSPENDED'}]} loaded more/>);
  expect(screen.getByText(/Resumen parcial/)).toBeInTheDocument();expect(screen.getByText('Empresas cargadas').parentElement).toHaveTextContent('2');expect(screen.queryByText(/Usuarios totales|Premium|20%/)).not.toBeInTheDocument()
 })
 it('all three actual company states have text and an icon, not color alone',()=>{
  const view=render(<CompanyStatus status="ACTIVE"/>);expect(screen.getByText('Activa')).toBeInTheDocument();expect(view.container.querySelector('svg')).toHaveAttribute('aria-hidden','true')
  view.rerender(<CompanyStatus status="SUSPENDED"/>);expect(screen.getByText('Suspendida')).toBeInTheDocument()
  view.rerender(<CompanyStatus status="PENDING_ACTIVATION"/>);expect(screen.getByText('Pendiente de activación')).toBeInTheDocument()
 })
 it('filters clearly target loaded companies with exact state values',()=>{
  const onQuery=vi.fn(),onStatus=vi.fn();render(<CompanyListFilters query="" status="all" onQuery={onQuery} onStatus={onStatus} onSearch={()=>{}}/>);
  fireEvent.change(screen.getByRole('searchbox',{name:/Buscar en empresas cargadas/}),{target:{value:'1234567890123'}});expect(onQuery).toHaveBeenCalledWith('1234567890123')
  fireEvent.change(screen.getByRole('combobox',{name:/Filtrar estado/}),{target:{value:'PENDING_ACTIVATION'}});expect(onStatus).toHaveBeenCalledWith('PENDING_ACTIVATION')
  expect(screen.getAllByRole('option')).toHaveLength(4)
 })
 it('complementary panel focuses on mount and returns focus without pretending to be modal',()=>{
  const opener=document.createElement('button');document.body.append(opener);opener.focus()
  const onClose=vi.fn(),view=render(<WorkspacePanel title="Nueva empresa" disabled={false} onClose={onClose}><p>Formulario</p></WorkspacePanel>)
  const panel=screen.getByRole('complementary',{name:'Nueva empresa'});expect(panel).toHaveFocus();expect(panel).not.toHaveAttribute('aria-modal');expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(within(panel).getByRole('region',{name:'Contenido desplazable de nueva empresa'})).toHaveAttribute('tabindex','0')
  fireEvent.click(within(panel).getByRole('button',{name:'Cerrar nueva empresa'}));expect(onClose).toHaveBeenCalledTimes(1)
  view.unmount();expect(opener).toHaveFocus();opener.remove()
 })
 it('cannot close the panel during a pending write',()=>{
  const onClose=vi.fn();render(<WorkspacePanel title="Nueva empresa" disabled onClose={onClose}><p>Formulario</p></WorkspacePanel>);fireEvent.click(screen.getByRole('button',{name:'Cerrar nueva empresa'}));expect(onClose).not.toHaveBeenCalled()
 })
 it('search supports submit and blocks pending queries',()=>{
  const onSearch=vi.fn();const props={query:'ropa',status:'all',onQuery:vi.fn(),onStatus:vi.fn(),onSearch};const view=render(<CompanyListFilters {...props}/>);
  fireEvent.click(screen.getByRole('button',{name:'Buscar empresas'}));expect(onSearch).toHaveBeenCalledTimes(1)
  view.rerender(<CompanyListFilters {...props} disabled/>);fireEvent.submit(screen.getByRole('searchbox').closest('form')!);expect(onSearch).toHaveBeenCalledTimes(1)
 })
})
