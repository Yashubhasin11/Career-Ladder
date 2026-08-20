FROM php:8.2-fpm

# Install system dependencies
RUN apt-get update && apt-get install -y \
    libssl-dev \
    unzip \
    && rm -rf /var/lib/apt/lists/*

# Install MongoDB extension
RUN pecl install mongodb && docker-php-ext-enable mongodb

# Set working directory
WORKDIR /var/www/html

# The source code will be mounted as a volume in docker-compose
