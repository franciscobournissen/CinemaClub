package org.example.service;

import org.slf4j.Logger;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Emits audit lines only after the surrounding transaction commits, so a rolled-back
 * operation never leaves an audit trace. Without an active transaction it logs immediately.
 */
final class AuditLog {
    private AuditLog() {
    }

    /** Same contract as {@code logger.info(format, args)}; arguments are evaluated by the caller beforehand. */
    static void info(Logger logger, String format, Object... args) {
        Object[] captured = args.clone();
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            logger.info(format, captured);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    logger.info(format, captured);
                } catch (RuntimeException e) {
                    // The data is already committed: an audit failure must never break the request.
                    logger.warn("No se pudo escribir la línea de auditoría tras el commit", e);
                }
            }
        });
    }
}
