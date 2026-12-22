import React from "react";

import { Delete, DragIndicator, Edit } from "@mui/icons-material";
import type { Meta, StoryContext, StoryObj } from "@storybook/react";
import { orderBy, range } from "lodash";

import { SortableList } from "@lib/components/SortableList";
import { arrayMove } from "@lib/utils/arrays";

import { Banner } from "../Banner";
import { Button } from "../Button";
import { Typography } from "../Typography";

import type { TableSortState } from "./typesAndEnums";
import { SortDirection } from "./typesAndEnums";

import type { RowRenderContext, TableRootProps, TableRowProps } from ".";
import { Table } from ".";

type TExampleData = { id: number; email: string; name: string; disabled?: true };
const EXAMPLE_DATA: TExampleData[] = [
    { id: 0, name: "Grace Wilson", email: "wilson.g@example.com" },
    { id: 1, name: "David Brown", email: "d.brown@example.com" },
    { id: 2, name: "Jack Anderson", email: "andersoj@example.com" },
    { id: 3, name: "Alice Johnson", email: "ajohnson@example.com" },
    { id: 4, name: "Henry Moore", email: "moore.h@example.com" },
    { id: 5, name: "Iris Taylor", email: "t.iris@example.com" },
    { id: 6, name: "Bob Smith", email: "smithb@example.com", disabled: true },
    { id: 7, name: "Emma Davis", email: "e.davis@example.com" },
    { id: 8, name: "Carol Williams", email: "c.williams@example.com" },
    { id: 9, name: "Frank Miller", email: "millerf@example.com" },
    { id: 10, name: "David Brown", email: "brown.david@example.com" },
    { id: 11, name: "David Brown", email: "a.brown@example.com" },
    { id: 12, name: "Alice Johnson", email: "johnson.a@example.com" },
];

const EXAMPLE_DATA_LARGE = range(0, 100).map((i) => {
    const d = EXAMPLE_DATA[i % EXAMPLE_DATA.length];
    return { ...d, id: i };
});

const EXAMPLE_DATA_EXTRA_LARGE = range(0, 5000).map((i) => {
    const d = EXAMPLE_DATA[i % EXAMPLE_DATA.length];
    return { ...d, id: i };
});

const meta: Meta<typeof Table.Root> = {
    title: "Components/Table",
    component: Table.Root,
    tags: ["autodocs"],
    parameters: {
        layout: "centered",
    },
    argTypes: {
        sortable: { control: "radio", options: [false, true, "multiple"] },
        selectable: { control: "radio", options: [false, true, "multiple"] },
        size: { control: "select", options: ["small", "default", "large"] },
    },

    decorators: [
        (Story) => {
            return (
                // TODO: Can't get the layout and stuff to stretch horizontally in a nice way, so hard-coding some sizes here
                <div className="flex h-full w-[80vw] max-w-[850px] items-center">
                    <Story />
                </div>
            );
        },
        // Add state variables to keep track of sorting and selection state
        function SortableAndSelectable(Story, ctx: StoryContext<TableRootProps>) {
            const [rowSelection, setRowSelection] = React.useState<string[] | string | null>(null);
            const [tableSortingState, setTableSortingState] = React.useState<TableSortState | TableSortState[] | null>(
                null,
            );

            return (
                <>
                    <Story
                        args={{
                            ...ctx.args,
                            // @ts-expect-error -- Storybook typing struggles a bit with the "multiple" narrowing
                            columnSorting: tableSortingState,
                            onChangeColumnSort: setTableSortingState,

                            // @ts-expect-error -- Storybook typing struggles a bit with the "multiple" narrowing
                            rowSelection: rowSelection,
                            onChangeRowSelection: setRowSelection,
                        }}
                    />

                    {(ctx.args.sortable || ctx.args.selectable) && (
                        <Banner layoutClassName="mt-md gap-y-3xs flex rounded bg-neutral-canvas text-body-sm fixed py-2xs px-2xs">
                            {ctx.args.sortable && (
                                <Typography family="body" size="xs" as="p">
                                    <strong>Sort State:</strong> {JSON.stringify(tableSortingState, null, 2)}
                                </Typography>
                            )}

                            {ctx.args.selectable && (
                                <Typography family="body" size="xs" as="p">
                                    <strong>Selected Row:</strong> {JSON.stringify(rowSelection ?? "None")}
                                </Typography>
                            )}
                        </Banner>
                    )}
                </>
            );
        },
    ],
};

export default meta;
type Story = StoryObj<typeof Table.Root>;

export const Default: Story = {
    render: (args) => (
        <Table.Root layoutClassName="w-full" {...args}>
            <Table.Head>
                <Table.Column colKey="id">ID</Table.Column>
                <Table.Column colKey="name">Name</Table.Column>
                <Table.Column colKey="email">Email</Table.Column>
            </Table.Head>
            <Table.Body
                rows={[
                    { id: 0, name: "Grace Wilson", email: "wilson.g@example.com" },
                    { id: 1, name: "David Brown", email: "d.brown@example.com" },
                    { id: 2, name: "Jack Anderson", email: "andersoj@example.com" },
                ]}
            >
                {(props, ctx) => (
                    <Table.Row {...props}>
                        <Table.Cell>{ctx.row.id}</Table.Cell>
                        <Table.Cell>{ctx.row.name}</Table.Cell>
                        <Table.Cell>{ctx.row.email}</Table.Cell>
                    </Table.Row>
                )}
            </Table.Body>
            <Table.Foot>
                <Table.Row>
                    <Table.Cell colSpan={5}>Total items: 3</Table.Cell>
                </Table.Row>
            </Table.Foot>
        </Table.Root>
    ),
};

export const NoData: Story = {
    parameters: {
        docs: {
            description: {
                story: 'If a table body is empty, it will automatically render a "No data" row',
            },
        },
    },
    render: (args) => (
        <Table.Root layoutClassName="w-full" {...args}>
            <Table.Head>
                <Table.Column colKey="id">ID</Table.Column>
                <Table.Column colKey="name">Name</Table.Column>
                <Table.Column colKey="email">Email</Table.Column>
            </Table.Head>
            <Table.Body>{/* Left empty */}</Table.Body>
        </Table.Root>
    ),
};

export const Sorting: Story = {
    args: { sortable: true },
    parameters: {
        docs: {
            description: {
                story: "Demonstrates table sorting functionality. **Note:** Sorting state is purely visual - the actual data sorting must be handled externally by the parent component. The `columnSorting` prop controls the visual state, but you are responsible for sorting the table rows correctly",
            },
        },
    },
    render: function SortingComp(args) {
        const sortedTableData = React.useMemo(() => {
            if (Array.isArray(args.columnSorting)) return EXAMPLE_DATA;
            const { columnKey, direction } = args.columnSorting ?? {};

            if (!columnKey || !direction || direction === SortDirection.NONE) return EXAMPLE_DATA;

            return orderBy(EXAMPLE_DATA, columnKey, direction);
        }, [args.columnSorting]);

        return (
            <Table.Root {...args} layoutClassName="w-[80vw]">
                <Table.Head>
                    <Table.Column colKey="id">ID</Table.Column>
                    <Table.Column colKey="name">Name</Table.Column>
                    <Table.Column colKey="email">Email</Table.Column>
                </Table.Head>
                <Table.Body rows={sortedTableData}>{renderRow}</Table.Body>
            </Table.Root>
        );
    },
};

export const SortingMultiple: Story = {
    args: { sortable: "multiple" },
    parameters: {
        docs: {
            description: {
                story: "Demonstrates table sorting functionality. **Note:** Sorting state is purely visual - the actual data sorting must be handled externally by the parent component. The `columnSorting` prop controls the visual state, but you are responsible for sorting the table rows correctly",
            },
        },
    },
    render: function SortingComp(args) {
        const sortedTableData = React.useMemo(() => {
            if (!Array.isArray(args.columnSorting)) return EXAMPLE_DATA;
            if (!args.columnSorting.length) return EXAMPLE_DATA;

            return orderBy(
                EXAMPLE_DATA,
                args.columnSorting.map((s) => s.columnKey),
                args.columnSorting.map((s) => s.direction as "asc" | "desc"),
            );
        }, [args.columnSorting]);

        return (
            <Table.Root {...args} layoutClassName="w-[80vw]">
                <Table.Head>
                    <Table.Column colKey="id">ID</Table.Column>
                    <Table.Column colKey="name">Name</Table.Column>
                    <Table.Column colKey="email">Email</Table.Column>
                </Table.Head>
                <Table.Body rows={sortedTableData}>{renderRow}</Table.Body>
            </Table.Root>
        );
    },
};

export const NestedHeaders: Story = {
    args: { sortable: true },
    render: function SortingComp(args) {
        return (
            <Table.Root layoutClassName="w-[80vw]" {...args}>
                <Table.Head>
                    <Table.Column colKey="id">ID</Table.Column>
                    <Table.Column>
                        User Information
                        <Table.Column>
                            Name
                            <Table.Column colKey="firstName">First Name</Table.Column>
                            <Table.Column colKey="lastName">Last Name</Table.Column>
                        </Table.Column>
                        <Table.Column>
                            Contact
                            <Table.Column colKey="email">Email</Table.Column>
                            <Table.Column>
                                Phone
                                <Table.Column colKey="mobile">Mobile</Table.Column>
                                <Table.Column colKey="landline">Landline</Table.Column>
                            </Table.Column>
                        </Table.Column>
                    </Table.Column>
                    <Table.Column>
                        Metadata
                        <Table.Column>
                            Timestamps
                            <Table.Column>
                                Created
                                <Table.Column colKey="createdDate">Date</Table.Column>
                                <Table.Column colKey="createdTime">Time</Table.Column>
                            </Table.Column>
                            <Table.Column colKey="modified">Modified</Table.Column>
                        </Table.Column>
                        <Table.Column colKey="status">Status</Table.Column>
                    </Table.Column>
                </Table.Head>

                <Table.Body
                    rows={[
                        {
                            id: 0,
                            firstName: "Grace",
                            lastname: "Wilson",
                            mail: "wilson.g@example.com",
                            mobile: "+1-555-0100",
                            landline: "+1-555-0101",
                            createdDate: "2024-01-15",
                            createdTime: "09:30:00",
                            modifiedDate: "2024-01-20",
                            status: "Active",
                        },
                    ]}
                >
                    {(p, ctx) => (
                        <Table.Row {...p}>
                            <Table.Cell>{ctx.row.id}</Table.Cell>
                            <Table.Cell>{ctx.row.firstName}</Table.Cell>
                            <Table.Cell>{ctx.row.lastname}</Table.Cell>
                            <Table.Cell>{ctx.row.mail}</Table.Cell>
                            <Table.Cell>{ctx.row.mobile}</Table.Cell>
                            <Table.Cell>{ctx.row.landline}</Table.Cell>
                            <Table.Cell>{ctx.row.createdDate}</Table.Cell>
                            <Table.Cell>{ctx.row.createdTime}</Table.Cell>
                            <Table.Cell>{ctx.row.modifiedDate}</Table.Cell>
                            <Table.Cell>{ctx.row.status}</Table.Cell>
                        </Table.Row>
                    )}
                </Table.Body>
            </Table.Root>
        );
    },
};

export const Selectable: Story = {
    args: { selectable: true, compact: true },
    parameters: {
        docs: {
            description: {
                story: `\
Table rows can be made selectable using the \`selectable\` prop. Set to \`true\` to enable single-select, and \`"multiple"\` to enable multi-select.

**Note:** When a table is selectable, each row needs to be supplied a unique \`rowKey\` prop. Additionally, the \`Table.Root\` component need to be supplied with available keys and list lengths to allow keyboard navigation`,
            },
        },
    },

    render: (args) => (
        <Table.Root layoutClassName="w-[80vw]" fixed {...args}>
            <Table.Head>
                <Table.Column colKey="id">ID</Table.Column>
                <Table.Column colKey="name">Name</Table.Column>
                <Table.Column colKey="email">Email</Table.Column>
            </Table.Head>
            <Table.Body rows={EXAMPLE_DATA}>{renderRow}</Table.Body>
            <Table.Foot>
                <Table.Row>
                    <Table.Cell colSpan={3}>
                        Selected:{" "}
                        {Array.isArray(args.rowSelection)
                            ? `${args.rowSelection.length} item(s)`
                            : String(args.rowSelection)}
                    </Table.Cell>
                </Table.Row>
            </Table.Foot>
        </Table.Root>
    ),
};

export const Compact: Story = {
    args: { compact: true },
    render: (args) => (
        <Table.Root layoutClassName="w-[80vw]" {...args}>
            <Table.Head>
                <Table.Column colKey="id">ID</Table.Column>
                <Table.Column colKey="name">Name</Table.Column>
                <Table.Column colKey="email">Email</Table.Column>
            </Table.Head>
            <Table.Body rows={EXAMPLE_DATA}>{renderRow}</Table.Body>
        </Table.Root>
    ),
};

export const Overflow: Story = {
    args: { compact: true },
    render: (args) => (
        <Table.Root layoutClassName="w-full max-h-[50vh] overflow-auto" {...args}>
            <Table.Head sticky>
                <Table.Column colKey="id">ID</Table.Column>
                <Table.Column colKey="name">Name</Table.Column>
                <Table.Column colKey="email">Email</Table.Column>
            </Table.Head>

            <Table.Body rows={EXAMPLE_DATA_LARGE}>{renderRow}</Table.Body>

            <Table.Foot sticky>
                <Table.Row>
                    <Table.Cell colSpan={3}>Total items: 100</Table.Cell>
                </Table.Row>
            </Table.Foot>
        </Table.Root>
    ),
};

export const WithVirtualization: Story = {
    args: { compact: true },
    parameters: {
        docs: {
            description: {
                story: "Table body can be virtualized for large datasets. \n\n**Note:** Virtualization is only supported for vertical scrolling, and requires a fixed row height to work correctly. Additionally, to avoid layout shifts as new content is scrolled into view, a the `fixed` prop should be used, along with reasonable column widths.",
            },
        },
    },

    render: function WithVirtualizationComp(args) {
        return (
            <Table.Root fixed layoutClassName="w-full max-h-[50vh] overflow-auto" {...args}>
                <Table.Head sticky>
                    <Table.Column width={60} colKey="id">
                        ID
                    </Table.Column>
                    <Table.Column width={320} colKey="name">
                        Name
                    </Table.Column>
                    <Table.Column width={320} colKey="email">
                        Email
                    </Table.Column>
                </Table.Head>
                <Table.Body rows={EXAMPLE_DATA_EXTRA_LARGE}>{renderRow}</Table.Body>

                <Table.Foot sticky>
                    <Table.Row>
                        <Table.Cell colSpan={3}>Total items: {EXAMPLE_DATA_EXTRA_LARGE.length}</Table.Cell>
                    </Table.Row>
                </Table.Foot>
            </Table.Root>
        );
    },
};

export const PinnedColumns: Story = {
    args: { compact: true, selectable: true },
    parameters: {
        docs: {
            description: {
                story: "Columns with `pinned` stay pinned while scrolling horizontally; body cells inherit it from their column, and a pinned group column pins its sub-columns with derived offsets. **Note:** when pinning multiple columns, column widths must be specified to ensure correct positioning!",
            },
        },
    },
    render: function PinnedColumnsComp(args) {
        const extraColumns = range(0, 8).map((i) => `metric${i}`);

        return (
            <Table.Root layoutClassName="w-full" height="50vh" {...args} fixed>
                <Table.Head sticky>
                    <Table.Column width={220} pinned>
                        Identity
                        <Table.Column width={60} colKey="id">
                            ID
                        </Table.Column>
                        <Table.Column width={160} colKey="name">
                            Name
                        </Table.Column>
                    </Table.Column>
                    <Table.Column width={extraColumns.length * 120}>
                        Metrics
                        {extraColumns.map((key) => (
                            <Table.Column key={key} width={120} colKey={key}>
                                {key}
                            </Table.Column>
                        ))}
                    </Table.Column>
                </Table.Head>
                <Table.Body
                    rows={range(0, 5).flatMap((copy) =>
                        EXAMPLE_DATA.map((datum) => ({ datum, id: `${copy}-${datum.id}` })),
                    )}
                >
                    {(props, { row }) => (
                        <Table.Row {...props}>
                            <Table.Cell>{row.id}</Table.Cell>
                            <Table.Cell>{row.datum.name}</Table.Cell>
                            {extraColumns.map((key, i) => (
                                <Table.Cell key={key}>{(row.datum.id * 10 + i).toFixed(1)}</Table.Cell>
                            ))}
                        </Table.Row>
                    )}
                </Table.Body>
            </Table.Root>
        );
    },
};

export const WithSortableList: Story = {
    name: "With SortableList",
    render: function DraggableComponent(args) {
        const tableBodyRef = React.useRef<HTMLTableSectionElement | null>(null);

        const [orderedData, setOrderedData] = React.useState(EXAMPLE_DATA);

        function handleItemMoved(movedItemId: string, position: number) {
            setOrderedData((prev) => {
                const oldPos = prev.findIndex((d) => d.id === Number(movedItemId));
                return arrayMove(prev, oldPos, position);
            });
        }

        return (
            <SortableList className="w-full" isMoveAllowed={() => true} onItemMoved={handleItemMoved}>
                <SortableList.ScrollContainer>
                    <Table.Root layoutClassName="table-fixed" {...args}>
                        <SortableList.NoDropZone>
                            <Table.Head>
                                {/* Add column to show the drag indicator, and explicitly make it unsortable */}
                                <Table.Column width={1} colKey="handle" sortable={false} />
                                <Table.Column colKey="id">ID</Table.Column>
                                <Table.Column colKey="name">Name</Table.Column>
                                <Table.Column colKey="email">Email</Table.Column>
                            </Table.Head>
                        </SortableList.NoDropZone>
                        <SortableList.Content>
                            <Table.Body ref={tableBodyRef} rows={orderedData}>
                                {(props, { row }) => (
                                    <SortableList.Item id={String(row.id)}>
                                        <Table.Row {...props}>
                                            <Table.Cell>
                                                <SortableList.DragHandle className="flex items-center justify-center">
                                                    <DragIndicator fontSize="inherit" className="pointer-events-none" />
                                                </SortableList.DragHandle>
                                            </Table.Cell>
                                            <Table.Cell>{row.id}</Table.Cell>
                                            <Table.Cell>{row.name}</Table.Cell>
                                            <Table.Cell>{row.email}</Table.Cell>
                                        </Table.Row>
                                    </SortableList.Item>
                                )}
                            </Table.Body>
                        </SortableList.Content>
                    </Table.Root>
                </SortableList.ScrollContainer>
            </SortableList>
        );
    },
};

export const RowActions: Story = {
    args: { compact: true, selectable: true },
    parameters: {
        docs: {
            description: {
                story: "When making a table where the rows contain focusable elements, the elements should be removed from tab navigation if the row is not focused (this can be seen via `ctx.isFocused`)",
            },
        },
    },
    render: (args) => (
        <Table.Root layoutClassName="w-[80vw]" {...args}>
            <Table.Head>
                <Table.Column colKey="id">ID</Table.Column>
                <Table.Column colKey="name">Name</Table.Column>
                <Table.Column colKey="email">Email</Table.Column>
                <Table.Column layoutClassName="text-right" colKey="actions">
                    Actions
                </Table.Column>
            </Table.Head>
            <Table.Body rows={EXAMPLE_DATA}>{(props, ctx) => <ActionRow {...props} ctx={ctx} />}</Table.Body>
        </Table.Root>
    ),
};

function ActionRow(props: TableRowProps & { ctx: RowRenderContext<TExampleData> }) {
    const { ctx, ...rowProps } = props;

    const rowIsFocused = ctx.isFocused;

    return (
        <Table.Row {...rowProps} layoutClassName={ctx.row.disabled ? "line-through" : undefined}>
            <Table.Cell>{ctx.row.id}</Table.Cell>
            <Table.Cell>{ctx.row.name}</Table.Cell>
            <Table.Cell>{ctx.row.email}</Table.Cell>
            <Table.Cell>
                <div className="gap-2xs flex justify-end">
                    <Button
                        variant="ghost"
                        tone="neutral"
                        size="small"
                        iconOnly
                        disabled={ctx.row.disabled}
                        tabIndex={rowIsFocused ? 0 : -1}
                        onClick={() => alert(`Edit row ${ctx.row.id}: ${ctx.row.name}`)}
                    >
                        <Edit />
                    </Button>
                    <Button
                        variant="ghost"
                        tone="neutral"
                        size="small"
                        iconOnly
                        disabled={ctx.row.disabled}
                        tabIndex={rowIsFocused ? 0 : -1}
                        onClick={() => alert(`Delete row ${ctx.row.id}: ${ctx.row.name}`)}
                    >
                        <Delete />
                    </Button>
                </div>
            </Table.Cell>
        </Table.Row>
    );
}

function renderRow(props: TableRowProps, { row }: RowRenderContext<TExampleData>) {
    return (
        <Table.Row key={row.id} {...props} layoutClassName={row.disabled ? "line-through" : undefined}>
            {Object.entries(row).map(([k, v]) => (
                <React.Fragment key={k}>{k !== "disabled" && <Table.Cell>{v}</Table.Cell>}</React.Fragment>
            ))}
        </Table.Row>
    );
}
