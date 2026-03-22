import { jsPDF } from 'jspdf'
import { saveAs } from 'file-saver'

function timestamp() {
  return new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15)
}

export function downloadTxt(summary: string) {
  const blob = new Blob([summary], { type: 'text/plain;charset=utf-8' })
  saveAs(blob, `signsense_summary_${timestamp()}.txt`)
}

export function downloadPdf(summary: string) {
  const doc  = new jsPDF()
  const ts   = new Date().toLocaleString()
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text('SignSense Session Summary', 20, 20)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Generated: ${ts}`, 20, 30)
  doc.setFontSize(12)
  const lines = doc.splitTextToSize(summary, 170)
  doc.text(lines, 20, 45)
  doc.save(`signsense_summary_${timestamp()}.pdf`)
}
