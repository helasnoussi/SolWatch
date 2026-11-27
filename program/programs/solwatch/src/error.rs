use anchor_lang::prelude::*;

#[error_code]
pub enum SolWatchError {
    #[msg("Only the registry authority can log alerts")]
    Unauthorized,
    #[msg("Severity must be between 1 and 3")]
    InvalidSeverity,
    #[msg("Unknown alert category")]
    InvalidCategory,
    #[msg("Alert counter overflow")]
    CounterOverflow,
}
