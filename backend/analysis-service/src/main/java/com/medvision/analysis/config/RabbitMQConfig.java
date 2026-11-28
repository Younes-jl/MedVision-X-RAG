package com.medvision.analysis.config;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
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
    public MessageConverter jacksonMessageConverter() {
        return new Jackson2JsonMessageConverter();
    }
}
