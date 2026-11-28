package com.medvision.analysis.exception;

public class UpstreamUnavailableException extends RuntimeException {

    public UpstreamUnavailableException(String serviceName, Throwable cause) {
        super("Service distant temporairement indisponible : " + serviceName, cause);
    }
}
