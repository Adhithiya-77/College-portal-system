import Modal from './Modal'

export default function ConfirmationDialog({ title, message, confirmLabel = 'Delete', onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p>{message}</p>
      <div className="form-actions">
        <button className="btn" onClick={onClose}>Keep</button>
        <button className="btn btn-danger" onClick={async () => { await onConfirm(); onClose() }}>{confirmLabel}</button>
      </div>
    </Modal>
  )
}
