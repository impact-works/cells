# Eric Evans · Domain concepts and responsibilities

Use the example to choose the concepts the model needs. Name them in the language of their bounded context, give each rule an owner and make that choice visible in code and tests. If a term changes the meaning of a scenario, bring that example back to discovery. See the [bounded-context reference](../../ubiquitous-language/references/bounded-context.md) for differences in language across models. [Evans, *Domain-Driven Design Reference*, “Ubiquitous Language” and “Model-Driven Design”](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)

## Identity and value

Ask whether people care about following the same thing through changes. If they do, model an entity with a stable way to distinguish it. If its attributes fully describe it, consider a value object whose replacement represents a different value. In a fictional Cells example, two Records named Sam are distinct entities. A name correction changes one label. The Link still points to the same Record. [Evans, “Entities” and “Value Objects”](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)

## Rules and facts

Give the aggregate root responsibility for maintaining the invariants of its boundary. If a domain operation has no natural entity or value owner, give the operation an explicit domain service with a contract in domain language. Leave request orchestration and I/O to the application and its adapters. [Evans, “Aggregates”, “Services” and “Isolate the Domain”](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf). [Cells’ ports and adapters decision](../../../../docs/adrs/0004-isolate-io.md)

Choose event names for occurrences the domain recognises. A change that appeared as a generic grid edit can record that two Records were unlinked. Capture the identity and facts necessary to interpret the occurrence. Explain any translation when conveying the outcome to another context. [Evans, “Domain Events”](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf)
