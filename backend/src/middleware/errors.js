export function notFound(req, res) {
  res.status(404).json({ message: 'Endpoint not found' })
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: error.message })
  }
  if (error.code === 11000) {
    return res.status(409).json({ message: 'That value is already in use' })
  }
  console.error(error)
  res.status(error.status || 500).json({
    message: error.status ? error.message : 'An unexpected server error occurred',
  })
}
