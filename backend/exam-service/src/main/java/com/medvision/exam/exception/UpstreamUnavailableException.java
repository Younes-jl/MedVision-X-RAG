package com.medvision.exam.exception;

public class UpstreamUnavailableException extends RuntimeException {

    public UpstreamUnavailableException(String serviceName, Throwable cause) {
        super("Service distant temporairement indisponible : " + serviceName, cause);
    }
}
