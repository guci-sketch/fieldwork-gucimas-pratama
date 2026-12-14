import test from 'node:test'
import assert from 'node:assert/strict'
import { terbilangRupiah } from '../src/shared/lib/terbilang.ts'
import { calcTotals, buildNomorSurat } from '../src/shared/lib/quotationConfig.ts'

// Only deterministic common-library regression; quotation issuance and
// commercial workflow belong to the separate ERP, not thesis UAT.
test('Shared document helper: Bahasa Indonesia terbilang regression', () => {
  assert.equal(terbilangRupiah(0), 'Nol Rupiah')
  assert.equal(terbilangRupiah(150000), 'Seratus Lima Puluh Ribu Rupiah')
  assert.equal(terbilangRupiah(25500000), 'Dua Puluh Lima Juta Lima Ratus Ribu Rupiah')
  assert.equal(terbilangRupiah(1250000000), 'Satu Miliar Dua Ratus Lima Puluh Juta Rupiah')
})

test('Shared quotation helper: arithmetic under configured legacy factor, not tax-law certification', () => {
  const items = [{qty:100,harga:100000},{qty:200,harga:50000}]
  const result = calcTotals({items, diskonPct:10, ppn:true})
  assert.equal(result.subtotal, 20000000)
  assert.equal(result.diskonRp, 2000000)
  assert.equal(result.setelahDiskon, 18000000)
  assert.equal(result.ppnRp, 1980000)
  assert.equal(result.total, 19980000)
  assert.equal(terbilangRupiah(result.total), 'Sembilan Belas Juta Sembilan Ratus Delapan Puluh Ribu Rupiah')
  assert.equal(calcTotals({items,diskonPct:10,ppn:false}).total,18000000)
  assert.equal(calcTotals({items,diskonPct:10,ppn:true,ppnDppFaktor:11/12}).total,19980000)
})

test('Shared numbering formatter: draft is distinct from official number; AR/PCO and sequence preserved', () => {
  assert.equal(buildNomorSurat('AR','PH','2026','12',1,'DRF'),'GP-DRF/AR/PH/2026/12/0001')
  assert.equal(buildNomorSurat('AR','PH','2026','12',1),'GP/AR/PH/2026/12/0001')
  assert.equal(buildNomorSurat('PCO','PH','2026','12',9),'GP/PCO/PH/2026/12/0009')
})

test.skip('ERP centralized number issuance, persistence and concurrent sequence uniqueness — requires isolated Guci-App database')
