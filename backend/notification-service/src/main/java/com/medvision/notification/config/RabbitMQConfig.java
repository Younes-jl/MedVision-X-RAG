package com.medvision.notification.config;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.support.converter.DefaultJackson2JavaTypeMapper;
import org.springframework.amqp.support.converter.Jackson2JavaTypeMapper;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RabbitMQConfig {

    @Bean
    public TopicExchange medvisionExchange(@Value("${app.rabbitmq.exchange:medvision.events}") String exchange) {
        return new TopicExchange(exchange, true, false);
    }

    @Bean
    public Queue notificationQueue(
            @Value("${app.rabbitmq.queue:medvision.notifications.queue}") String queueName) {
        return new Queue(queueName, true);
    }

    @Bean
    public Binding notificationBinding(
            Queue notificationQueue,
            TopicExchange medvisionExchange,
            @Value("${app.rabbitmq.routing-key:analysis.completed}") String routingKey) {
        return BindingBuilder.bind(notificationQueue).to(medvisionExchange).with(routingKey);
    }

    @Bean
    public Queue patientAccountQueue(
            @Value("${app.rabbitmq.patient-account-queue:medvision.patient-account.queue}") String queueName) {
        return new Queue(queueName, true);
    }

    @Bean
    public Binding patientAccountBinding(
            Queue patientAccountQueue,
            TopicExchange medvisionExchange,
            @Value("${app.rabbitmq.patient-account-routing-key:patient.account.created}") String routingKey) {
        return BindingBuilder.bind(patientAccountQueue).to(medvisionExchange).with(routingKey);
    }

    @Bean
    public MessageConverter jacksonMessageConverter() {
        Jackson2JsonMessageConverter converter = new Jackson2JsonMessageConverter();
        DefaultJackson2JavaTypeMapper typeMapper = new DefaultJackson2JavaTypeMapper();
        typeMapper.setTypePrecedence(Jackson2JavaTypeMapper.TypePrecedence.INFERRED);
        converter.setJavaTypeMapper(typeMapper);
        return converter;
    }
}
